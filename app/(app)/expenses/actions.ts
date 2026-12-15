'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { requireRole } from '@/lib/auth'
import { aiEnabled } from '@/lib/ai/client'
import { extractReceipt } from '@/lib/ai/receipt'
import { isMissingSchemaError } from '@/lib/types/new-tables'
import { EXPENSE_CATEGORIES } from './categories'

const WRITERS = ['admin', 'family'] as const

type Result = { ok?: true; error?: string }

const uuid = z.string().uuid()

const ExpenseSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date'),
  amount: z.coerce
    .number({ message: 'Amount must be a number' })
    .finite('Amount must be a number')
    .min(0, 'Amount must be a non-negative number')
    .max(1_000_000, 'Amount is too large'),
  category: z.enum(EXPENSE_CATEGORIES, { message: 'Pick a category' }),
  description: z.string().trim().min(1, 'Description is required').max(500, 'Description is too long'),
  paid_by: z.string().optional(),
  booking_request_id: z.string().optional(),
})

function parseExpense(formData: FormData) {
  return ExpenseSchema.safeParse({
    date: String(formData.get('date') ?? '').trim(),
    amount: String(formData.get('amount') ?? '').trim(),
    category: String(formData.get('category') ?? '').trim(),
    description: String(formData.get('description') ?? ''),
    paid_by: String(formData.get('paid_by') ?? '').trim() || undefined,
    booking_request_id: String(formData.get('booking_request_id') ?? '').trim() || undefined,
  })
}

function optionalUuid(v: string | undefined): string | null | 'invalid' {
  if (!v) return null
  return uuid.safeParse(v).success ? v : 'invalid'
}

export async function createExpense(formData: FormData): Promise<{ ok?: true; id?: string; error?: string }> {
  const profile = await requireRole(WRITERS)
  const parsed = parseExpense(formData)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid expense' }
  const e = parsed.data
  const paidBy = optionalUuid(e.paid_by) ?? profile.id
  const bookingRequestId = optionalUuid(e.booking_request_id)
  if (paidBy === 'invalid' || bookingRequestId === 'invalid') return { error: 'Invalid reference' }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('expenses')
    .insert({
      date: e.date,
      // Store as integer pence to avoid float math drift later.
      amount_pence: Math.round(e.amount * 100),
      currency: 'GBP',
      category: e.category,
      description: e.description,
      paid_by: paidBy,
      booking_request_id: bookingRequestId,
      created_by: profile.id,
    })
    .select('id')
    .single()
  if (error || !data) return { error: error?.message ?? 'Failed to save expense' }

  revalidatePath('/expenses')
  return { ok: true, id: data.id as string }
}

export async function updateExpense(id: string, formData: FormData): Promise<Result> {
  await requireRole(WRITERS)
  if (!uuid.safeParse(id).success) return { error: 'Missing id' }
  const parsed = parseExpense(formData)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid expense' }
  const e = parsed.data
  const paidBy = optionalUuid(e.paid_by)
  if (paidBy === 'invalid') return { error: 'Invalid payer' }

  const supabase = await createClient()
  const patch: Record<string, unknown> = {
    date: e.date,
    amount_pence: Math.round(e.amount * 100),
    category: e.category,
    description: e.description,
    ...(paidBy ? { paid_by: paidBy } : {}),
  }
  // RLS gates to admin OR own row; .select() tells us whether it matched.
  let res = await supabase
    .from('expenses')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id')
  if (res.error && isMissingSchemaError(res.error)) {
    res = await supabase.from('expenses').update(patch).eq('id', id).select('id')
  }
  if (res.error) return { error: res.error.message }
  if (!res.data?.length) return { error: 'Expense not found or not yours to edit' }

  revalidatePath('/expenses')
  return { ok: true }
}

export type DeletedExpense = {
  id: string
  date: string
  amount_pence: number
  currency: string
  category: string
  description: string
  paid_by: string | null
  booking_request_id: string | null
  created_by: string | null
  created_at: string
  receipt_attachment_id?: string | null
}

/** Delete; returns the deleted row so the client can offer Undo. */
export async function deleteExpense(id: string): Promise<{ ok?: true; deleted?: DeletedExpense; error?: string }> {
  await requireRole(WRITERS)
  if (!uuid.safeParse(id).success) return { error: 'Missing id' }
  const supabase = await createClient()
  // RLS gates to admin OR own row
  const { data, error } = await supabase.from('expenses').delete().eq('id', id).select('*')
  if (error) return { error: error.message }
  const row = data?.[0] as DeletedExpense | undefined
  if (!row) return { error: 'Expense not found or not yours to delete' }
  revalidatePath('/expenses')
  return { ok: true, deleted: row }
}

const RestoreSchema = z.object({
  id: uuid,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount_pence: z.number().int().min(0),
  currency: z.string().max(8),
  category: z.enum(EXPENSE_CATEGORIES),
  description: z.string().max(500),
  paid_by: uuid.nullable(),
  booking_request_id: uuid.nullable(),
  created_by: uuid.nullable(),
  created_at: z.string(),
  receipt_attachment_id: uuid.nullable().optional(),
})

/** Undo for deleteExpense: re-insert the row with its original id. */
export async function restoreExpense(row: DeletedExpense): Promise<Result> {
  const profile = await requireRole(WRITERS)
  const parsed = RestoreSchema.safeParse(row)
  if (!parsed.success) return { error: 'Could not restore that expense' }
  const r = parsed.data
  // Only the original creator or an admin may restore.
  if (profile.role !== 'admin' && r.created_by !== profile.id) return { error: 'Not allowed' }
  const supabase = await createClient()
  const { receipt_attachment_id, ...base } = r
  let res = await supabase.from('expenses').insert(
    receipt_attachment_id ? { ...base, receipt_attachment_id } : base,
  )
  if (res.error && isMissingSchemaError(res.error)) {
    res = await supabase.from('expenses').insert(base)
  }
  if (res.error) {
    // RLS may insist created_by = auth.uid() — fall back to the admin.
    const retry = await supabase.from('expenses').insert({ ...base, created_by: profile.id })
    if (retry.error) return { error: retry.error.message }
  }
  revalidatePath('/expenses')
  return { ok: true }
}

/** Store the uploaded receipt's attachment id on the expense. */
export async function linkReceipt(expenseId: string, attachmentId: string): Promise<Result> {
  await requireRole(WRITERS)
  if (!uuid.safeParse(expenseId).success || !uuid.safeParse(attachmentId).success) {
    return { error: 'Invalid id' }
  }
  const supabase = await createClient()
  const { error } = await supabase
    .from('expenses')
    .update({ receipt_attachment_id: attachmentId })
    .eq('id', expenseId)
  // Before db/11 the column doesn't exist; the attachment is still found
  // by (kind='expense', entity_id=expense id), so this is non-fatal.
  if (error && !isMissingSchemaError(error)) return { error: error.message }
  revalidatePath('/expenses')
  return { ok: true }
}

export type ReceiptPrefill = {
  date: string | null
  amount: string | null
  category: string | null
  description: string | null
}

const RECEIPT_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])

/** "Read receipt": extract date / total / category / description with AI. */
export async function readReceipt(formData: FormData): Promise<{ ok?: true; prefill?: ReceiptPrefill; error?: string }> {
  await requireRole(WRITERS)
  if (!(await aiEnabled())) return { error: 'AI is not enabled' }
  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) return { error: 'Pick a receipt first' }
  if (file.size > 10 * 1024 * 1024) return { error: 'Receipt is larger than 10MB' }
  const mime = (file.type || '').toLowerCase()
  if (!RECEIPT_MIMES.has(mime)) return { error: 'Use a JPG, PNG, WEBP or PDF receipt' }

  const res = await extractReceipt({ data: Buffer.from(await file.arrayBuffer()), mimeType: mime })
  if (!res.ok) return { error: res.reason }
  return {
    ok: true,
    prefill: {
      date: res.date,
      amount: res.amountPence != null ? (res.amountPence / 100).toFixed(2) : null,
      category: res.category,
      description: res.description,
    },
  }
}
