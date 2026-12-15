import { z } from 'zod'
import { requireRole, ForbiddenError } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { CATEGORY_LABEL } from '../categories'

const Query = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
})

/** Quote a CSV cell and defuse spreadsheet formula injection. */
function cell(v: unknown): string {
  let s = v == null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

/** GET /expenses/export[?from=YYYY-MM-DD&to=YYYY-MM-DD] → CSV (admin/family). */
export async function GET(request: Request) {
  try {
    await requireRole(['admin', 'family'])
  } catch (err) {
    if (err instanceof ForbiddenError) return new Response('Forbidden', { status: 403 })
    throw err
  }

  const url = new URL(request.url)
  const parsed = Query.safeParse({
    from: url.searchParams.get('from') || undefined,
    to: url.searchParams.get('to') || undefined,
  })
  if (!parsed.success) return new Response('Invalid date range', { status: 400 })

  const supabase = await createClient()
  let q = supabase
    .from('expenses')
    .select('date, amount_pence, currency, category, description, payer:profiles!expenses_paid_by_fkey(full_name)')
    .order('date', { ascending: true })
    .limit(10000)
  if (parsed.data.from) q = q.gte('date', parsed.data.from)
  if (parsed.data.to) q = q.lte('date', parsed.data.to)
  const { data, error } = await q
  if (error) return new Response('Could not load expenses', { status: 500 })

  const lines = [['Date', 'Amount', 'Currency', 'Category', 'Description', 'Paid by'].map(cell).join(',')]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const r of (data as any[]) ?? []) {
    lines.push(
      [
        r.date,
        (Number(r.amount_pence) / 100).toFixed(2),
        r.currency,
        CATEGORY_LABEL[r.category] ?? r.category,
        r.description,
        r.payer?.full_name ?? '',
      ]
        .map(cell)
        .join(','),
    )
  }

  const stamp = new Date().toISOString().slice(0, 10)
  return new Response('﻿' + lines.join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="foxgrove-expenses-${stamp}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
