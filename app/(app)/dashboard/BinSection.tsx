import {
  formatBinDate,
  type UpcomingGroup,
  type BinReminder,
} from '@/lib/bin-collections'
import { House, Moon, Truck } from 'lucide-react'
import Link from 'next/link'
import { Icon } from '@/components/ui'
import BinIcon from '../_bin-icon'

/**
 * Compact upcoming-collections card shown on the dashboard.
 *
 * - If there's a reminder for today (put_out / today / bring_in), it's
 *   shown as an actionable banner at the top of the card.
 * - Below that: the next 3 collection dates.
 */
export default function BinSection({
  upcoming,
  reminder,
  hasError,
  notConfigured,
}: {
  upcoming: UpcomingGroup[]
  reminder: BinReminder | null
  hasError: boolean
  notConfigured: boolean
}) {
  if (notConfigured) {
    return (
      <section className="fg-card p-5">
        <h2 className="fg-section-label mb-2">Bin collections</h2>
        <p className="text-small fg-muted">
          Set up by entering your council iCal URL in{' '}
          <Link href="/admin/house-info" className="fg-link">
            House info
          </Link>
          .
        </p>
      </section>
    )
  }

  if (upcoming.length === 0 && !reminder) {
    return (
      <section className="fg-card p-5">
        <h2 className="fg-section-label mb-2">Bin collections</h2>
        <p className="text-small fg-muted">
          {hasError
            ? "Couldn't reach the council site this time — we'll retry on the next dashboard load."
            : 'No upcoming collections in the feed.'}
        </p>
      </section>
    )
  }

  return (
    <section className="fg-card p-5">
      <h2 className="fg-section-label mb-3">Bin collections</h2>

      {reminder && <ReminderBanner reminder={reminder} />}

      {upcoming.length > 0 && (
        <ul className="mt-3 space-y-2">
          {upcoming.map((g) => (
            <li
              key={g.date}
              className="flex items-baseline justify-between gap-3 flex-wrap pb-2 border-b last:border-b-0"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <span className="text-small font-semibold fg-ink shrink-0">{formatBinDate(g.date)}</span>
              <span className="text-meta fg-ink text-right flex items-center gap-3 flex-wrap justify-end">
                {g.services.map((svc) => (
                  <span
                    key={svc}
                    className="inline-flex items-center gap-1.5"
                    title={svc}
                  >
                    <BinIcon service={svc} size={18} />
                    <span>{svc}</span>
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ReminderBanner({ reminder }: { reminder: BinReminder }) {
  const tone =
    reminder.kind === 'put_out'
      ? { cls: 'fg-callout--warn', icon: Moon }
      : reminder.kind === 'today'
        ? { cls: 'fg-callout--success', icon: Truck }
        : { cls: 'fg-callout--info', icon: House }

  const headline =
    reminder.kind === 'put_out'
      ? `Tonight: put the bins out for tomorrow's collection`
      : reminder.kind === 'today'
        ? `Today: bins are being collected`
        : `Today: bring the bins back in`

  return (
    <div role="status" className={`fg-callout ${tone.cls}`}>
      <Icon icon={tone.icon} size={20} />
      <div className="flex-1">
        <div className="font-semibold">{headline}</div>
        <div className="text-meta mt-1 flex items-center gap-3 flex-wrap fg-muted">
          <span className="fg-num">{formatBinDate(reminder.collectionDate)}</span>
          {reminder.services.map((svc) => (
            <span key={svc} className="inline-flex items-center gap-1.5" title={svc}>
              <BinIcon service={svc} size={18} />
              <span>{svc}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
