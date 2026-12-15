'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { requireRole, STAFF_ROLES } from '@/lib/auth'
import { notifyAfter } from '@/lib/notify'
import { isMissingSchemaError } from '@/lib/types/new-tables'

type Result = { ok?: true; error?: string }
const uuid = z.string().uuid()
const MISSING = 'Run db/11_improvements.sql to enable consumables.'

function fmtQty(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

/**
 * Nudge a stock level up or down. Admin + cleaner. When stock crosses
 * down through the low threshold, admins get one notification.
 */
export async function adjustConsumable(
  id: string,
  delta: number,
): Promise<{ ok?: true; quantity?: number; error?: string }> {
  const profile = await requireRole(STAFF_ROLES)
  const parsed = z.object({ id: uuid, delta: z.number().finite().min(-1000).max(1000) }).safeParse({ id, delta })
  if (!parsed.success) return { error: 'Invalid change' }
  const supabase = await createClient()

  const { data: row, error: readErr } = await supabase
    .from('consumables')
    .select('id, name, unit, quantity, low_threshold')
    .eq('id', id)
    .maybeSingle()
  if (readErr) return { error: isMissingSchemaError(readErr) ? MISSING : readErr.message }
  if (!row) return { error: 'Item not found' }

  const before = Number(row.quantity)
  const threshold = Number(row.low_threshold)
  const after = Math.max(0, Math.round((before + parsed.data.delta) * 100) / 100)

  // Compare-and-set on the old quantity so two people tapping at once
  // can't silently overwrite each other.
  const { data: updated, error } = await supabase
    .from('consumables')
    .update({ quantity: after, updated_by: profile.id, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('quantity', before)
    .select('quantity')
  if (error) return { error: error.message }
  if (!updated?.length) return { error: 'Someone else just changed this — refresh and try again.' }

  if (before > threshold && after <= threshold) {
    notifyAfter({
      roles: ['admin'],
      kind: 'consumable_low',
      title: `Running low: ${row.name}`,
      body: `${fmtQty(after)} ${row.unit ?? ''} left (alert at ${fmtQty(threshold)}). Updated by ${profile.full_name}.`.replace(/\s+/g, ' '),
      url: '/consumables',
    })
  }

  revalidatePath('/consumables')
  return { ok: true, quantity: after }
}

const ItemSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  location: z
    .string()
    .trim()
    .max(60)
    .transform((v) => v || null),
  unit: z
    .string()
    .trim()
    .max(20)
    .transform((v) => v || 'each'),
  quantity: z.coerce.number().finite().min(0, 'Quantity cannot be negative').max(100000),
  low_threshold: z.coerce.number().finite().min(0, 'Threshold cannot be negative').max(100000),
  notes: z
    .string()
    .trim()
    .max(500)
    .transform((v) => v || null),
})

/** Admin: create (no id) or edit an item. */
export async function saveConsumable(id: string | null, formData: FormData): Promise<Result> {
  const profile = await requireRole(['admin'])
  if (id && !uuid.safeParse(id).success) return { error: 'Invalid item' }
  const parsed = ItemSchema.safeParse({
    name: String(formData.get('name') ?? ''),
    location: String(formData.get('location') ?? ''),
    unit: String(formData.get('unit') ?? ''),
    quantity: String(formData.get('quantity') ?? '0') || '0',
    low_threshold: String(formData.get('low_threshold') ?? '1') || '1',
    notes: String(formData.get('notes') ?? ''),
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid item' }
  const supabase = await createClient()
  const values = { ...parsed.data, updated_by: profile.id, updated_at: new Date().toISOString() }
  const { error } = id
    ? await supabase.from('consumables').update(values).eq('id', id)
    : await supabase.from('consumables').insert(values)
  if (error) return { error: isMissingSchemaError(error) ? MISSING : error.message }
  revalidatePath('/consumables')
  return { ok: true }
}

/** Admin: remove an item. */
export async function deleteConsumable(id: string): Promise<Result> {
  await requireRole(['admin'])
  if (!uuid.safeParse(id).success) return { error: 'Invalid item' }
  const supabase = await createClient()
  const { error } = await supabase.from('consumables').delete().eq('id', id)
  if (error) return { error: error.message }
  revalidatePath('/consumables')
  return { ok: true }
}
