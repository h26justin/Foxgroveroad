import { fmtTime, type PlanEntry } from '@/lib/gatherings/logic'

/** Read-only plan shown on the arrival and invite pages. */
export default function GuestPlan({ days }: { days: { day: string; entries: PlanEntry[] }[] }) {
  if (days.length === 0) return <p style={{ fontSize: 14, color: 'var(--color-muted)' }}>The plan is still coming together. Check back soon.</p>
  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {days.map((d) => (
        <div key={d.day}>
          <h3 style={{ fontSize: 17, marginBottom: 4 }}>
            {new Date(d.day + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
          </h3>
          <ul>
            {d.entries.map((e, i) => (
              <li key={i} style={{ display: 'grid', gridTemplateColumns: '68px minmax(0,1fr)', gap: 8, padding: '7px 0', borderTop: '1px solid var(--color-border)', fontSize: 14 }}>
                <span style={{ color: 'var(--color-muted)' }}>{fmtTime(e.time)}</span>
                <span>
                  {e.text}
                  {e.detail && <span style={{ display: 'block', fontSize: 13, color: 'var(--color-muted)', whiteSpace: 'pre-line' }}>{e.detail}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
