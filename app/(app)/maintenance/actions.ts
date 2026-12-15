'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { requireRole } from '@/lib/auth'
import { todayISO } from '@/lib/dates'
import { isMissingSchemaError } from '@/lib/types/new-tables'
import { computeNextDue, MAINTENANCE_SUGGESTIONS } from './schedule'

type Result = { ok?: true; error?: string }
const uuid = z.string().uuid()
const MISSING = 'Run db/11_improvements.sql to enable the maintenance schedule.'
const isoDate = z
  .string()
  .optional()
  .transform((v) => v || null)
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Invalid date')

const ItemSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  category: z
    .string()
    .trim()
    .max(60)
    .transform((v) => v || null),
  frequency_months: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : null))
    .refine((v) => v === null || (Number.isInteger(v) && v > 0 && v <= 240), 'Frequency must be 1–240 months'),
  last_done_on: isoDate,
  next_due_on: isoDate,
  contact_id: z
    .string()
    .optional()
    .transform((v) => v || null)
    .refine((v) => v === null || uuid.safeParse(v).success, 'Invalid contact'),
  notes: z
    .string()
    .trim()
    .max(1000)
    .transform((v) => v || null),
})

function fail(error: { code?: string; message: string }): Result {
  return { error: isMissingSchemaError(error) ? MISSING : error.message }
}

/** Admin: create (id null) or edit a planned item. */
export async function saveMaintenanceItem(id: string | null, formData: FormData): Promise<Result> {
  await requireRole(['admin'])
  if (id && !uuid.safeParse(id).success) return { error: 'Invalid item' }
  const get = (k: string) => String(formData.get(k) ?? '')
  const parsed = ItemSchema.safeParse({
    name: get('name'),
    category: get('category'),
    frequency_months: get('frequency_months') || undefined,
    last_done_on: get('last_done_on') || undefined,
    next_due_on: get('next_due_on') || undefined,
    contact_id: get('contact_id') || undefined,
    notes: get('notes'),
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid item' }
  const v = parsed.data
  const row = {
    ...v,
    next_due_on: computeNextDue(v.last_done_on, v.frequency_months, v.next_due_on) ?? (v.frequency_months ? todayISO() : null),
  }
  const supabase = await createClient()
  const { error } = id
    ? await supabase.from('maintenance_items').update(row).eq('id', id)
    : await supabase.from('maintenance_items').insert(row)
  if (error) return fail(error)
  revalidatePath('/maintenance')
  return { ok: true }
}

/** Admin: add one of the common UK checks, due today (so it gets scheduled). */
export async function addSuggestedItem(name: string): Promise<Result> {
  await requireRole(['admin'])
  const s = MAINTENANCE_SUGGESTIONS.find((x) => x.name === name)
  if (!s) return { error: 'Unknown suggestion' }
  const supabase = await createClient()
  const { error } = await supabase.from('maintenance_items').insert({
    name: s.name,
    category: s.category,
    frequency_months: s.frequency_months,
    next_due_on: todayISO(),
  })
  if (error) return fail(error)
  revalidatePath('/maintenance')
  return { ok: true }
}

/** Admin: done today → last_done_on = today, next_due_on = today + frequency. */
export async function markMaintenanceDone(id: string): Promise<Result & { nextDue?: string | null }> {
  await requireRole(['admin'])
  if (!uuid.safeParse(id).success) return { error: 'Invalid item' }
  const supabase = await createClient()
  const { data: item, error: readErr } = await supabase
    .from('maintenance_items')
    .select('frequency_months')
    .eq('id', id)
    .maybeSingle()
  if (readErr) return fail(readErr)
  if (!item) return { error: 'Item not found' }
  const today = todayISO()
  const nextDue = computeNextDue(today, (item.frequency_months as number | null) ?? null, null)
  const { error } = await supabase
    .from('maintenance_items')
    .update({ last_done_on: today, next_due_on: nextDue })
    .eq('id', id)
  if (error) return fail(error)
  revalidatePath('/maintenance')
  return { ok: true, nextDue }
}

/** Admin: remove an item. */
export async function deleteMaintenanceItem(id: string): Promise<Result> {
  await requireRole(['admin'])
  if (!uuid.safeParse(id).success) return { error: 'Invalid item' }
  const supabase = await createClient()
  const { error } = await supabase.from('maintenance_items').delete().eq('id', id)
  if (error) return fail(error)
  revalidatePath('/maintenance')
  return { ok: true }
}
