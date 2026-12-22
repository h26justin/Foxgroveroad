import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { formatDate, formatDateShort } from '@/lib/dates'
import { planForParty } from '@/lib/gatherings/data'
import { findInvite } from '@/lib/gatherings/invite'
import GuestPlan from '../GuestPlan'
import RsvpForm from './RsvpForm'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'You’re invited',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
}

/** Public, tokenised: the token is the credential (see lib/gatherings/invite.ts). */
export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const found = await findInvite(token)
  if (!found) notFound()
  const { guest, gathering } = found
  const [plan, address] = await Promise.all([
    guest.rsvp === 'no' ? [] : planForParty([guest]),
    createAdminClient().from('house_settings').select('value').eq('key', 'address').maybeSingle(),
  ])

  return (
    <main style={{ minHeight: '100dvh', padding: 'max(24px, env(safe-area-inset-top)) 16px max(40px, env(safe-area-inset-bottom))' }}>
      <div className="fg-card" style={{ maxWidth: 600, margin: '0 auto', padding: 'clamp(20px, 5vw, 36px)' }}>
        <p className="text-sm" style={{ color: 'var(--color-muted)' }}>Hello {guest.name}</p>
        <h1 style={{ fontSize: 34 }}>{gathering.name}</h1>
        <p className="mt-1" style={{ color: 'var(--color-muted)' }}>
          {formatDateShort(gathering.starts_on)} to {formatDate(gathering.ends_on)}
          {address.data?.value && <><br />{address.data.value}</>}
        </p>
        <section style={{ marginTop: 28 }}>
          <RsvpForm
            token={token}
            guest={{
              rsvp: guest.rsvp,
              diet: guest.diet,
              arrives_on: guest.arrives_on,
              arrives_time: guest.arrives_time,
              arrives_by_flight: guest.arrives_by_flight,
              arrives_detail: guest.arrives_detail,
              leaves_on: guest.leaves_on,
              leaves_time: guest.leaves_time,
              leaves_by_flight: guest.leaves_by_flight,
              leaves_detail: guest.leaves_detail,
              needs_taxi: guest.needs_taxi,
            }}
          />
        </section>
        {plan.map((p) => (
          <section key={p.name} style={{ marginTop: 36 }}>
            <h2 style={{ fontSize: 24, marginBottom: 12 }}>The plan</h2>
            <GuestPlan days={p.days} />
          </section>
        ))}
      </div>
    </main>
  )
}
