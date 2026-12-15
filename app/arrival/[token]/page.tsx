import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { asSettingsMap } from '@/lib/house-settings'
import {
  BedDouble,
  CookingPot,
  Heart,
  Info,
  MapPin,
  Wifi,
  type LucideIcon,
} from 'lucide-react'
import { Icon } from '@/components/ui'

type BookingRow = {
  id: string
  check_in: string
  check_out: string
  adults: number | null
  children: number | null
  notes: string | null
  requested_by: string | null
  requester: { full_name: string | null } | null
  arrival_token_expires_at?: string | null
  arrival_note?: string | null
}
type BedRow = {
  id: string
  guest_name: string | null
  beds: { name: string | null; rooms: { name: string | null; floor: number | null } | null } | null
}

/**
 * Public arrival packet for a guest. Reached via a per-booking opaque
 * token (set on the booking_requests row when it's approved). The token
 * IS the auth — anyone with the URL can read the page. Designed to be
 * shared by the admin via copy-paste.
 *
 * No cookies / no session. Service role client because the arrival
 * page is anonymous — calendar-app style.
 */
export const dynamic = 'force-dynamic'

// Token-gated page: keep it out of search indexes and don't leak the URL
// via the Referer header on outbound links. (Referrer-Policy: no-referrer
// is also sent as a response header for /arrival/* from next.config.ts.)
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
}

const BOOKING_COLS =
  'id, check_in, check_out, adults, children, notes, requested_by, requester:profiles!booking_requests_requested_by_fkey(full_name)'

/** Days after check-out that a link keeps working when no explicit expiry is set. */
const DEFAULT_GRACE_DAYS = 2

function isExpired(checkOut: string, explicitExpiry: string | null | undefined) {
  const expiry = explicitExpiry
    ? new Date(explicitExpiry)
    : new Date(
        new Date(checkOut + 'T23:59:59Z').getTime() +
          DEFAULT_GRACE_DAYS * 24 * 60 * 60 * 1000,
      )
  return Number.isNaN(expiry.getTime()) || Date.now() > expiry.getTime()
}

export default async function ArrivalPacketPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params

  // Token shape: 48 hex chars (24 bytes). Reject anything else without
  // touching the DB.
  if (!/^[a-f0-9]{48}$/.test(token)) {
    notFound()
  }

  const admin = createAdminClient()

  // arrival_token_expires_at arrives with db/11_improvements.sql. Until
  // that migration is applied the column doesn't exist (Postgres 42703),
  // so retry without it and fall back to check_out + grace period.
  const lookup = (cols: string) =>
    admin
      .from('booking_requests')
      .select(cols)
      .eq('arrival_token', token)
      .eq('status', 'approved')
      .maybeSingle()

  let res = await lookup(`${BOOKING_COLS}, arrival_token_expires_at, arrival_note`)
  if (res.error?.code === '42703') res = await lookup(BOOKING_COLS)

  const booking = res.data
  if (!booking) notFound()
  const b = booking as unknown as BookingRow
  if (isExpired(b.check_out, b.arrival_token_expires_at)) notFound()

  const [settingsRes, bedsRes] = await Promise.all([
    admin.from('house_settings').select('key, value'),
    admin
      .from('bookings')
      .select(
        'id, guest_name, beds:beds!bookings_bed_id_fkey(name, rooms:rooms!beds_room_id_fkey(name, floor))',
      )
      .eq('request_id', b.id)
      .eq('status', 'approved'),
  ])

  const settings = asSettingsMap((settingsRes.data ?? []) as { key: string; value: string }[])
  const beds = (bedsRes.data ?? []) as unknown as BedRow[]

  const requesterName: string = b.requester?.full_name?.split(' ')[0] ?? 'guest'

  const checkInDate = new Date(b.check_in + 'T00:00:00')
  const checkOutDate = new Date(b.check_out + 'T00:00:00')
  const nights = Math.round((checkOutDate.getTime() - checkInDate.getTime()) / 86400000)
  const houseName = settings.address || 'Foxgrove Road'
  const mapsHref = settings.address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.address)}`
    : null

  return (
    <main className="fg-arrival">
      <div className="fg-arrival-inner">
        <header className="fg-arrival-hero">
          <p className="fg-arrival-eyebrow">Your stay at {houseName}</p>
          <h1 className="fg-arrival-title">Welcome, {requesterName}</h1>

          <div className="fg-arrival-dates" aria-label="Your dates">
            <DateTile label="Arrive" date={checkInDate} time={settings.check_in_time || '3pm'} timePrefix="after" />
            <div className="fg-arrival-nights" aria-hidden="true">
              <span className="fg-num">{nights}</span>
              <span>night{nights === 1 ? '' : 's'}</span>
            </div>
            <DateTile label="Leave" date={checkOutDate} time={settings.check_out_time || '11am'} timePrefix="by" />
          </div>
        </header>

        {settings.address && (
          <Section icon={MapPin} title="Address">
            <p className="fg-arrival-address">{settings.address}</p>
            {mapsHref && (
              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="fg-arrival-action"
              >
                <Icon icon={MapPin} size={16} />
                Open in Maps
              </a>
            )}
          </Section>
        )}

        {(settings.wifi_ssid || settings.wifi_password) && (
          <Section icon={Wifi} title="WiFi">
            <dl className="fg-arrival-rows">
              {settings.wifi_ssid && <Row label="Network" value={settings.wifi_ssid} copyable />}
              {settings.wifi_password && <Row label="Password" value={settings.wifi_password} copyable />}
            </dl>
          </Section>
        )}

        {beds.length > 0 && (
          <Section icon={BedDouble} title="Where you’re sleeping">
            <dl className="fg-arrival-rows">
              {beds.map((bed) => {
                const roomName = bed.beds?.rooms?.name ?? 'Room'
                const bedName = bed.beds?.name ?? 'bed'
                return (
                  <Row
                    key={bed.id}
                    label={bed.guest_name ?? 'Guest'}
                    value={`${roomName} · ${bedName}`}
                  />
                )
              })}
            </dl>
          </Section>
        )}

        {b.arrival_note && (
          <Section icon={Heart} title="A note for you" tone="gold">
            <Paragraph>{b.arrival_note}</Paragraph>
          </Section>
        )}

        {settings.fridge_notes && (
          <Section icon={CookingPot} title="In the kitchen">
            <Paragraph>{settings.fridge_notes}</Paragraph>
          </Section>
        )}

        {settings.arrival_notes && (
          <Section icon={Info} title="A few more things">
            <Paragraph>{settings.arrival_notes}</Paragraph>
          </Section>
        )}

        <p className="fg-arrival-footer">
          Questions? Just reply to the message you got with this link.
        </p>
      </div>
    </main>
  )
}

function DateTile({
  label,
  date,
  time,
  timePrefix,
}: {
  label: string
  date: Date
  time: string
  timePrefix: string
}) {
  return (
    <div className="fg-arrival-date">
      <span className="fg-arrival-date-label">{label}</span>
      <span className="fg-arrival-date-day">
        {date.toLocaleDateString('en-GB', { weekday: 'short' })}
      </span>
      <span className="fg-arrival-date-num">
        {date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
      </span>
      <span className="fg-arrival-date-time">
        {timePrefix} {time}
      </span>
    </div>
  )
}

function Section({
  icon,
  title,
  tone,
  children,
}: {
  icon: LucideIcon
  title: string
  tone?: 'gold'
  children: React.ReactNode
}) {
  return (
    <section className={`fg-arrival-card${tone === 'gold' ? ' fg-arrival-card--gold' : ''}`}>
      <h2 className="fg-arrival-card-title">
        <span className="fg-icon-chip fg-icon-chip--sm" aria-hidden="true">
          <Icon icon={icon} size={16} />
        </span>
        {title}
      </h2>
      {children}
    </section>
  )
}

function Row({
  label,
  value,
  copyable = false,
}: {
  label: string
  value: string
  copyable?: boolean
}) {
  return (
    <div className="fg-arrival-row">
      <dt>{label}</dt>
      <dd className={copyable ? 'fg-arrival-copy' : undefined}>{value}</dd>
    </div>
  )
}

function Paragraph({ children }: { children: React.ReactNode }) {
  return <p className="fg-arrival-paragraph">{children}</p>
}
