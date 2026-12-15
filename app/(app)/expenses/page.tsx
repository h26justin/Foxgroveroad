import { requireProfile } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { getUserPrefs } from '@/lib/user-prefs'
import { listAttachmentsForEntities } from '@/lib/attachments'
import { aiEnabled } from '@/lib/ai/client'
import { isMissingSchemaError } from '@/lib/types/new-tables'
import { redirect } from 'next/navigation'
import SchemaHint from '../SchemaHint'
import ExpensesClient, { type ExpenseView } from './ExpensesClient'
import { CATEGORY_LABEL } from './categories'

export const revalidate = 30

const BASE_COLS =
  'id, date, amount_pence, currency, category, description, paid_by, booking_request_id, created_by, created_at, payer:profiles!expenses_paid_by_fkey(full_name)'

export default async function ExpensesPage() {
  const [profile, supabase] = await Promise.all([requireProfile(), createClient()])

  // Expenses are a household ledger: admin + family only.
  if (profile.role !== 'admin' && profile.role !== 'family') redirect('/housekeeping')
  const prefs = await getUserPrefs(profile.id)
  if (!prefs.show_expenses) redirect('/dashboard')

  const yearAgoISO = (() => {
    const d = new Date()
    d.setUTCFullYear(d.getUTCFullYear() - 1)
    return d.toISOString().slice(0, 10)
  })()

  const runList = (cols: string) =>
    supabase.from('expenses').select(cols).gte('date', yearAgoISO).order('date', { ascending: false }).limit(500)

  let schemaReady = true
  let expensesRes = await runList(BASE_COLS + ', receipt_attachment_id')
  if (expensesRes.error && isMissingSchemaError(expensesRes.error)) {
    schemaReady = false
    expensesRes = await runList(BASE_COLS)
  }

  const [payersRes, ai] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name')
      .in('role', ['admin', 'family'])
      .eq('is_deleted', false)
      .order('full_name'),
    aiEnabled(),
  ])

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const raw = (expensesRes.data as any[]) ?? []
  const receipts = await listAttachmentsForEntities(
    'expense',
    raw.map((r) => r.id as string),
  )

  const rows: ExpenseView[] = raw.map((r) => {
    const atts = receipts.get(r.id) ?? []
    const receipt = atts.find((a) => a.id === r.receipt_attachment_id) ?? atts[0] ?? null
    return {
      id: r.id as string,
      date: r.date as string,
      amount_pence: Number(r.amount_pence),
      currency: r.currency as string,
      category: r.category as string,
      description: r.description as string,
      paid_by: (r.paid_by as string | null) ?? null,
      payer_name: r.payer?.full_name ?? 'Someone',
      creator_id: (r.created_by as string | null) ?? null,
      receipt: receipt ? { url: receipt.signed_url, mime: receipt.mime_type } : null,
    }
  })

  const payers = ((payersRes.data as { id: string; full_name: string }[] | null) ?? []).map((p) => ({
    id: p.id,
    full_name: p.full_name,
  }))

  return (
    <>
      <SchemaHint show={profile.role === 'admin' && !schemaReady} feature="Expense editing timestamps and linked receipts" />
      <ExpensesClient
        expenses={rows}
        payers={payers}
        currentUserId={profile.id}
        currentUserName={profile.full_name}
        isAdmin={profile.role === 'admin'}
        todayISO={new Date().toISOString().slice(0, 10)}
        categoryLabels={CATEGORY_LABEL}
        aiEnabled={ai}
        schemaReady={schemaReady}
      />
    </>
  )
}
