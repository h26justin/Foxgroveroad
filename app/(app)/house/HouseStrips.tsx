import { formatDateRange } from '@/lib/dates'
import type { PanelRequest } from './panel/types'

/** At-a-glance counters above the House calendar (admin only). */
export function StatusStrip({
  stayingTonight,
  arrivingTomorrow,
  pendingCount,
  needsBedsCount,
  cotsNeededThisMonth,
}: {
  stayingTonight: number
  arrivingTomorrow: number
  pendingCount: number
  needsBedsCount: number
  cotsNeededThisMonth: number
}) {
  const chips: { label: string; count: number; tone: 'neutral' | 'amber' | 'red' | 'blue' }[] = [
    { label: 'staying tonight', count: stayingTonight, tone: 'blue' },
    { label: 'arriving tomorrow', count: arrivingTomorrow, tone: 'neutral' },
    { label: 'pending review', count: pendingCount, tone: pendingCount > 0 ? 'amber' : 'neutral' },
    { label: 'needs bed setup', count: needsBedsCount, tone: needsBedsCount > 0 ? 'red' : 'neutral' },
    { label: 'cots this month', count: cotsNeededThisMonth, tone: 'neutral' },
  ]
  return (
    <div className="fg-status-strip mb-4">
      {chips.map((c) => (
        <div key={c.label} className={`fg-status-chip fg-status-chip-${c.tone}`}>
          <span className="fg-status-chip-count">{c.count}</span>
          <span className="fg-status-chip-label">{c.label}</span>
        </div>
      ))}
    </div>
  )
}

/**
 * A tappable list of requests above the calendar — "Pending review" (amber)
 * or "Needs bed setup" (red accent).
 */
export function RequestStrip({
  title,
  tone,
  actionLabel,
  requests,
  onTap,
}: {
  title: string
  tone: 'amber' | 'red'
  actionLabel: string
  requests: PanelRequest[]
  onTap: (id: string) => void
}) {
  return (
    <section
      className="fg-card p-4 mb-4"
      style={tone === 'red' ? { borderLeft: '3px solid var(--color-red)' } : undefined}
    >
      <div className="flex items-center justify-between mb-2">
        <h2 className="fg-section-label" style={{ marginBottom: 0 }}>
          {title} ({requests.length})
        </h2>
      </div>
      <div className="space-y-2">
        {requests.map((r) => (
          <button key={r.id} type="button" onClick={() => onTap(r.id)} className="fg-pending-card">
            <div className="flex-1 min-w-0">
              <div className="text-sm" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-ink)' }}>
                {r.profiles?.full_name ?? 'Unknown'}
              </div>
              <div className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
                {formatDateRange(r.check_in, r.check_out)} · {r.adults}+{r.children}
              </div>
            </div>
            <span className={`fg-pill fg-pill-${tone} text-xs shrink-0`}>{actionLabel}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
