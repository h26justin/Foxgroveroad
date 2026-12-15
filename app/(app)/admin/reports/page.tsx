import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireRole } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { isFeatureEnabled } from '@/lib/feature-flags'
import { PageHeader } from '@/components/ui'
import { CATEGORY_LABEL } from '../../expenses/categories'

export const metadata: Metadata = { title: 'Reports' }

const MONTHS = 12

type Month = { key: string; label: string; start: string; end: string; days: number }

function lastMonths(n: number): Month[] {
  const now = new Date()
  const out: Month[] = []
  for (let i = n - 1; i >= 0; i--) {
    const s = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
    const e = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 1, 1))
    out.push({
      key: s.toISOString().slice(0, 7),
      label: s.toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' }),
      start: s.toISOString().slice(0, 10),
      end: e.toISOString().slice(0, 10), // exclusive
      days: Math.round((e.getTime() - s.getTime()) / 86_400_000),
    })
  }
  return out
}

const dayMs = 86_400_000
const toMs = (iso: string) => Date.parse(iso.slice(0, 10) + 'T00:00:00Z')

function gbp(pence: number) {
  return `£${(pence / 100).toLocaleString('en-GB', { maximumFractionDigits: 0 })}`
}
function median(xs: number[]): number | null {
  if (xs.length === 0) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
function fmtDuration(hours: number | null): string {
  if (hours == null) return '—'
  if (hours < 48) return `${Math.round(hours)} h`
  return `${(hours / 24).toFixed(1)} days`
}

export default async function ReportsPage() {
  await requireRole(['admin'])
  if (!(await isFeatureEnabled('reports'))) redirect('/dashboard')

  const months = lastMonths(MONTHS)
  const from = months[0].start
  const to = months[months.length - 1].end
  const supabase = await createClient()

  const [bedsRes, bookingsRes, logsRes, weeksRes, expensesRes, issuesRes] = await Promise.all([
    supabase.from('beds').select('id', { count: 'exact', head: true }),
    supabase
      .from('bookings')
      .select('check_in, check_out, status')
      .in('status', ['approved', 'checked_out'])
      .lt('check_in', to)
      .gt('check_out', from),
    supabase.from('cleaner_hour_logs').select('date, hours, cleaners(name)').gte('date', from).lt('date', to),
    supabase
      .from('cleaner_hours')
      .select('week_start_date, linda_hours, sam_hours, linda_hourly_at_submit, sam_hourly_at_submit, linda_bonus_per_sam_hour_at_submit')
      .gte('week_start_date', from)
      .lt('week_start_date', to),
    supabase.from('expenses').select('date, amount_pence, category').gte('date', from).lt('date', to),
    supabase
      .from('issues')
      .select('created_at, resolved_at, status')
      .or(`created_at.gte.${from},resolved_at.gte.${from}`),
  ])
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const rows = (r: { data: unknown }) => ((r.data as any[]) ?? [])

  // ── Occupancy: booked bed-nights / (beds × days), clipped to each month.
  const beds = bedsRes.count ?? 0
  const occupancy = months.map((m) => {
    const ms = toMs(m.start)
    const me = toMs(m.end)
    let nights = 0
    for (const b of rows(bookingsRes)) {
      const s = Math.max(toMs(b.check_in), ms)
      const e = Math.min(toMs(b.check_out), me)
      if (e > s) nights += Math.round((e - s) / dayMs)
    }
    const capacity = beds * m.days
    return { ...m, nights, pct: capacity > 0 ? (nights / capacity) * 100 : 0 }
  })

  // ── Cleaner hours (self-logged) and pay (weekly submissions).
  const cleanerNames = new Set<string>()
  const hoursBy = new Map<string, Map<string, number>>()
  for (const l of rows(logsRes)) {
    const name = l.cleaners?.name ?? 'Unknown'
    cleanerNames.add(name)
    const k = String(l.date).slice(0, 7)
    if (!hoursBy.has(k)) hoursBy.set(k, new Map())
    const m = hoursBy.get(k)!
    m.set(name, (m.get(name) ?? 0) + Number(l.hours))
  }
  const payBy = new Map<string, { hours: number; pence: number }>()
  for (const w of rows(weeksRes)) {
    const k = String(w.week_start_date).slice(0, 7)
    const lh = Number(w.linda_hours)
    const sh = Number(w.sam_hours)
    const pay = lh * Number(w.linda_hourly_at_submit) + sh * Number(w.linda_bonus_per_sam_hour_at_submit) + sh * Number(w.sam_hourly_at_submit)
    const cur = payBy.get(k) ?? { hours: 0, pence: 0 }
    payBy.set(k, { hours: cur.hours + lh + sh, pence: cur.pence + Math.round(pay * 100) })
  }
  const cleaners = [...cleanerNames].sort()
  const staff = months.map((m) => {
    const perCleaner = cleaners.map((c) => hoursBy.get(m.key)?.get(c) ?? 0)
    return {
      ...m,
      perCleaner,
      logged: perCleaner.reduce((a, b) => a + b, 0),
      paidHours: payBy.get(m.key)?.hours ?? 0,
      paidPence: payBy.get(m.key)?.pence ?? 0,
    }
  })

  // ── Spend by category.
  const spendCells = new Map<string, number>()
  const spendTotals = new Map<string, number>()
  const spendCats = new Set<string>()
  for (const e of rows(expensesRes)) {
    const k = String(e.date).slice(0, 7)
    spendCats.add(e.category)
    spendCells.set(`${e.category}|${k}`, (spendCells.get(`${e.category}|${k}`) ?? 0) + Number(e.amount_pence))
    spendTotals.set(k, (spendTotals.get(k) ?? 0) + Number(e.amount_pence))
  }
  const categories = [...spendCats].sort((a, b) => (CATEGORY_LABEL[a] ?? a).localeCompare(CATEGORY_LABEL[b] ?? b))

  // ── Issues opened / resolved / median time to resolve.
  const issues = rows(issuesRes)
  const allResolveHours: number[] = []
  const issueStats = months.map((m) => {
    const ms = toMs(m.start)
    const me = toMs(m.end)
    let opened = 0
    const resolveHours: number[] = []
    for (const i of issues) {
      const c = Date.parse(i.created_at)
      if (c >= ms && c < me) opened++
      if (i.resolved_at) {
        const r = Date.parse(i.resolved_at)
        if (r >= ms && r < me) {
          const h = (r - c) / 3_600_000
          resolveHours.push(h)
          allResolveHours.push(h)
        }
      }
    }
    return { ...m, opened, resolved: resolveHours.length, median: median(resolveHours) }
  })
  /* eslint-enable @typescript-eslint/no-explicit-any */

  const maxPct = Math.max(100, ...occupancy.map((o) => o.pct))
  const maxSpend = Math.max(1, ...spendTotals.values())
  const maxPaid = Math.max(1, ...staff.map((s) => s.paidPence))
  const maxLogged = Math.max(1, ...staff.map((s) => s.logged))
  const maxIssues = Math.max(1, ...issueStats.map((s) => Math.max(s.opened, s.resolved)))
  const overallMedian = median(allResolveHours)
  const totalNights = occupancy.reduce((a, o) => a + o.nights, 0)
  const totalSpend = [...spendTotals.values()].reduce((a, b) => a + b, 0)

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Reports" description={`The last ${MONTHS} months at a glance.`} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
        <Stat label="Bed-nights booked" value={totalNights.toLocaleString('en-GB')} />
        <Stat label="Beds" value={String(beds)} />
        <Stat label="Spend" value={gbp(totalSpend)} />
        <Stat label="Median time to fix" value={fmtDuration(overallMedian)} />
      </div>

      <Report title="Occupancy" description={beds ? `Booked bed-nights ÷ (${beds} beds × days in month).` : 'No beds set up yet.'}>
        <thead>
          <tr>
            <Th>Month</Th>
            <Th align="right">Bed-nights</Th>
            <Th>Occupancy</Th>
          </tr>
        </thead>
        <tbody>
          {occupancy.map((o) => (
            <tr key={o.key}>
              <RowHead>{o.label}</RowHead>
              <Td align="right">{o.nights}</Td>
              <Td>
                <Bar value={o.pct} max={maxPct} label={`${o.pct.toFixed(0)}%`} />
              </Td>
            </tr>
          ))}
        </tbody>
      </Report>

      <Report title="Cleaner hours & pay" description="Hours from the cleaners’ own logs; pay from the weekly hours submitted on the Pay page.">
        <thead>
          <tr>
            <Th>Month</Th>
            {cleaners.map((c) => (
              <Th key={c} align="right">
                {c} (h)
              </Th>
            ))}
            <Th>Logged hours</Th>
            <Th>Pay recorded</Th>
          </tr>
        </thead>
        <tbody>
          {staff.map((s) => (
            <tr key={s.key}>
              <RowHead>{s.label}</RowHead>
              {s.perCleaner.map((h, i) => (
                <Td key={cleaners[i]} align="right">
                  {h ? h.toFixed(1) : '—'}
                </Td>
              ))}
              <Td>
                <Bar value={s.logged} max={maxLogged} label={s.logged ? `${s.logged.toFixed(1)} h` : '—'} />
              </Td>
              <Td>
                <Bar value={s.paidPence} max={maxPaid} label={s.paidPence ? `${gbp(s.paidPence)} · ${s.paidHours.toFixed(1)} h` : '—'} />
              </Td>
            </tr>
          ))}
        </tbody>
      </Report>

      <Report title="Spend by category" description="From the expenses ledger.">
        <thead>
          <tr>
            <Th>Month</Th>
            {categories.map((c) => (
              <Th key={c} align="right">
                {CATEGORY_LABEL[c] ?? c}
              </Th>
            ))}
            <Th>Total</Th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => {
            const total = spendTotals.get(m.key) ?? 0
            return (
              <tr key={m.key}>
                <RowHead>{m.label}</RowHead>
                {categories.map((c) => {
                  const v = spendCells.get(`${c}|${m.key}`)
                  return (
                    <Td key={c} align="right" muted={!v}>
                      {v ? gbp(v) : '—'}
                    </Td>
                  )
                })}
                <Td>
                  <Bar value={total} max={maxSpend} label={total ? gbp(total) : '—'} />
                </Td>
              </tr>
            )
          })}
        </tbody>
      </Report>

      <Report title="Issues" description="Opened and resolved per month; median time from report to fix for issues resolved that month.">
        <thead>
          <tr>
            <Th>Month</Th>
            <Th>Opened</Th>
            <Th>Resolved</Th>
            <Th align="right">Median time to fix</Th>
          </tr>
        </thead>
        <tbody>
          {issueStats.map((s) => (
            <tr key={s.key}>
              <RowHead>{s.label}</RowHead>
              <Td>
                <Bar value={s.opened} max={maxIssues} label={String(s.opened)} tone="var(--color-amber)" />
              </Td>
              <Td>
                <Bar value={s.resolved} max={maxIssues} label={String(s.resolved)} tone="var(--color-green)" />
              </Td>
              <Td align="right">{fmtDuration(s.median)}</Td>
            </tr>
          ))}
        </tbody>
      </Report>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="fg-card p-3" style={{ borderLeft: '4px solid var(--color-gold)' }}>
      <div className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
        {label}
      </div>
      <div className="text-2xl fg-num" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-ink)' }}>
        {value}
      </div>
    </div>
  )
}

function Report({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  const id = `report-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`
  return (
    <section className="fg-card p-4 mb-6" aria-labelledby={id}>
      <h2 id={id} className="text-xl mb-1" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-ink)' }}>
        {title}
      </h2>
      <p className="text-xs mb-3" style={{ color: 'var(--color-muted)' }}>
        {description}
      </p>
      <div style={{ overflowX: 'auto' }}>
        <table className="w-full text-sm" style={{ borderCollapse: 'collapse', minWidth: 420 }}>
          <caption className="fg-sr-only">{title}</caption>
          {children}
        </table>
      </div>
    </section>
  )
}

function Th({ children, align = 'left' }: { children: React.ReactNode; align?: 'left' | 'right' }) {
  return (
    <th scope="col" className="fg-mono text-xs py-1 px-2 font-normal" style={{ textAlign: align, color: 'var(--color-muted)', whiteSpace: 'nowrap' }}>
      {children}
    </th>
  )
}

function RowHead({ children }: { children: React.ReactNode }) {
  return (
    <th scope="row" className="py-1 px-2 font-normal fg-mono text-xs" style={{ textAlign: 'left', borderTop: '1px solid var(--color-warm)', whiteSpace: 'nowrap' }}>
      {children}
    </th>
  )
}

function Td({ children, align = 'left', muted }: { children: React.ReactNode; align?: 'left' | 'right'; muted?: boolean }) {
  return (
    <td
      className="py-1 px-2 fg-num"
      style={{ textAlign: align, borderTop: '1px solid var(--color-warm)', color: muted ? 'var(--color-faint)' : 'var(--color-ink)', whiteSpace: 'nowrap' }}
    >
      {children}
    </td>
  )
}

/** CSS bar; the number is printed beside it so colour never carries meaning alone. */
function Bar({ value, max, label, tone = 'var(--color-gold)' }: { value: number; max: number; label: string; tone?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className="flex items-center gap-2" style={{ minWidth: 140 }} title={label}>
      <div aria-hidden="true" style={{ flex: 1, height: 10, background: 'var(--color-neutral-soft)', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: tone, borderRadius: 4 }} />
      </div>
      <span className="text-xs fg-num" style={{ minWidth: 64, color: 'var(--color-ink)' }}>
        {label}
      </span>
    </div>
  )
}
