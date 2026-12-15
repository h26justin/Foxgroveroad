import { House, Moon, Truck, type LucideIcon } from 'lucide-react'
import { Icon } from '@/components/ui'
import { formatBinDate, type reminderForToday } from '@/lib/bin-collections'
import BinIcon from '../_bin-icon'

type Reminder = NonNullable<ReturnType<typeof reminderForToday>>

const COPY: Record<
  Reminder['kind'],
  { bg: string; border: string; icon: LucideIcon; headline: string; sub: string }
> = {
  put_out: {
    bg: 'var(--color-warn-soft)',
    border: 'var(--color-amber)',
    icon: Moon,
    headline: 'Put the bins out tonight',
    sub: 'They go out the evening before the collection so the binmen catch them in the morning.',
  },
  today: {
    bg: 'var(--color-success-soft)',
    border: 'var(--color-green)',
    icon: Truck,
    headline: 'Bins are being collected today',
    sub: 'Once the lorry has been, the bins can come back in.',
  },
  bring_in: {
    bg: 'color-mix(in srgb, var(--color-blue) 12%, transparent)',
    border: 'var(--color-blue)',
    icon: House,
    headline: 'Bring the bins back in',
    sub: 'Collection was yesterday — pull them off the street and onto the property.',
  },
}

/** Big, action-oriented banner when today triggers a bin job. Server component. */
export default function BinReminderBanner({ reminder }: { reminder: Reminder }) {
  const c = COPY[reminder.kind] ?? COPY.bring_in
  return (
    <section
      role="status"
      className="rounded p-4 mb-5"
      style={{ background: c.bg, borderLeft: `6px solid ${c.border}` }}
    >
      <div className="flex items-start gap-4">
        <span style={{ color: c.border }}>
          <Icon icon={c.icon} size={28} />
        </span>
        <div className="flex-1">
          <div
            style={{ color: 'var(--color-ink)', fontFamily: 'var(--font-serif)', fontSize: 20, marginBottom: 2 }}
          >
            {c.headline}
          </div>
          <div className="text-sm" style={{ color: 'var(--color-ink)', marginBottom: 6 }}>
            {c.sub}
          </div>
          <div className="text-sm flex items-center gap-3 flex-wrap" style={{ color: 'var(--color-muted)' }}>
            <span className="fg-mono">{formatBinDate(reminder.collectionDate)}</span>
            {reminder.services.map((svc) => (
              <span key={svc} className="inline-flex items-center gap-1.5" title={svc}>
                <BinIcon service={svc} size={22} />
                <span className="fg-mono">{svc}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
