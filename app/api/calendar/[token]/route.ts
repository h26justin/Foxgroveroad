import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { buildBookingsIcs, type IcsBookingRow } from '@/lib/ics'

/**
 * Per-user iCal feed of approved bookings.
 *
 * URL: /api/calendar/<calendar_token>
 *
 * The token IS the auth — anyone with the URL can read the feed. We
 * use the admin (service-role) client because the request is
 * anonymous from a cookie perspective: calendar apps subscribe without
 * carrying any session.
 *
 * Format: minimal iCal (RFC 5545). All-day events using DTSTART/DTEND
 * with VALUE=DATE. Apple Calendar, Google Calendar, and Outlook all
 * accept this shape.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params

  // Token shape: 64 hex chars. Reject anything else without touching
  // the DB — denies a token-fishing scanner free queries.
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return new Response('Not found', { status: 404 })
  }

  const admin = createAdminClient()
  const { data: profile } = await admin
    .from('profiles')
    .select('id, full_name')
    .eq('calendar_token', token)
    .eq('is_deleted', false)
    .maybeSingle<{ id: string; full_name: string }>()

  if (!profile) {
    return new Response('Not found', { status: 404 })
  }

  const { data: requests } = await admin
    .from('booking_requests')
    .select('id, check_in, check_out, adults, children, notes')
    .eq('requested_by', profile.id)
    .eq('status', 'approved')
    .order('check_in')

  const ics = buildBookingsIcs(
    profile.full_name,
    (requests ?? []) as IcsBookingRow[],
  )

  return new Response(ics, {
    status: 200,
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      // Calendar apps poll on their own schedule; 5min lets them see
      // newly-approved bookings quickly without us serving stale data
      // for hours.
      'cache-control': 'private, max-age=300, must-revalidate',
      'x-robots-tag': 'noindex, nofollow',
      'referrer-policy': 'no-referrer',
    },
  })
}
