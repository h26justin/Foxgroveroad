import { requireProfile } from '@/lib/auth'
import { addDaysISO, todayISO } from '@/lib/dates'
import { getAllRoomStatuses } from '@/lib/room-status'
import { createTypedClient } from '@/lib/typed-supabase'
import HouseClient from './HouseClient'
import type {
  BookingGuest,
  ChildRow,
  LinkableProfile,
  PanelBooking,
  PanelRequest,
  PanelRoom,
  PickerGuest,
  RequesterNotes,
} from './panel/types'

// 30s soft cache — same pattern as /housekeeping.
export const revalidate = 30

/** Rolling calendar window, anchored at ?start= (default today). */
const WINDOW_DAYS = 31

/** "1 – 31 May 2026" within one month, else "23 May → 22 Jun 2026". */
function windowLabel(startISO: string, endISO: string): string {
  const start = new Date(startISO + 'T00:00:00Z')
  const end = new Date(endISO + 'T00:00:00Z')
  const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) =>
    d.toLocaleDateString('en-GB', { timeZone: 'UTC', ...opts })
  const sameMonth =
    start.getUTCFullYear() === end.getUTCFullYear() && start.getUTCMonth() === end.getUTCMonth()
  return sameMonth
    ? `${start.getUTCDate()} – ${fmt(end, { day: 'numeric', month: 'long', year: 'numeric' })}`
    : `${fmt(start, { day: 'numeric', month: 'short' })} → ${fmt(end, { day: 'numeric', month: 'short', year: 'numeric' })}`
}

export default async function HousePage({
  searchParams,
}: {
  searchParams: Promise<{
    start?: string
    booking?: string
    request?: string
    saved?: string
    error?: string
  }>
}) {
  const [profile, sp, supabase] = await Promise.all([
    requireProfile(),
    searchParams,
    createTypedClient(),
  ])

  const isAdmin = profile.role === 'admin'
  const today = todayISO()
  const startISO = sp.start && /^\d{4}-\d{2}-\d{2}$/.test(sp.start) ? sp.start : today
  const days = Array.from({ length: WINDOW_DAYS }, (_, i) => addDaysISO(startISO, i))
  const endISO = days[days.length - 1]
  // Exclusive upper bound so stays checking in on the last visible day load.
  const afterEndISO = addDaysISO(endISO, 1)

  // ── One parallel burst: every query is independent of the others. ──
  const [
    roomsRes,
    bedsRes,
    bookingsRes,
    requestsRes,
    childrenRes,
    templatesRes,
    checksRes,
    brgRes,
    pendingCountRes,
    needsBedsRes,
    guestPoolRes,
    familyProfilesRes,
    roomStatuses,
  ] = await Promise.all([
    supabase
      .from('rooms')
      .select('id, name, floor, room_type, is_owner_room, can_fit_cot')
      .eq('room_type', 'bedroom')
      .order('floor', { ascending: false })
      .order('name'),
    supabase.from('beds').select('id, name, bed_type, room_id'),
    // Approved bed-level bookings overlapping the window
    supabase
      .from('bookings')
      .select(
        'id, bed_id, check_in, check_out, request_id, guest_name, guest_id, status, beds:beds!bookings_bed_id_fkey(room_id), profiles:profiles!bookings_requested_by_fkey(full_name)',
      )
      .in('status', ['approved'])
      .lt('check_in', afterEndISO)
      .gt('check_out', startISO)
      .order('check_in'),
    // Pending + approved requests overlapping the window
    supabase
      .from('booking_requests')
      .select(
        'id, check_in, check_out, adults, adults_sharing, children, notes, status, requested_by, profiles:profiles!booking_requests_requested_by_fkey(full_name)',
      )
      .in('status', ['pending', 'approved'])
      .lt('check_in', afterEndISO)
      .gt('check_out', startISO)
      .order('check_in'),
    supabase
      .from('booking_request_children')
      .select('id, request_id, age_band, sleep_arrangement, position'),
    supabase.from('prearrival_templates').select('id, room_id, name, position').order('position'),
    supabase.from('prearrival_checks').select('id, booking_request_id, template_id, room_id'),
    // Who's on each booking (canonical guests)
    supabase
      .from('booking_request_guests')
      .select(
        'request_id, guest_id, position, guests:guests!booking_request_guests_guest_id_fkey(id, full_name, linked_profile_id)',
      )
      .order('position'),
    isAdmin
      ? supabase
          .from('booking_requests')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'pending')
      : null,
    // Approved, not-yet-finished requests; ones without bed rows need setup
    isAdmin
      ? supabase
          .from('booking_requests')
          .select('id, bookings:bookings!bookings_request_id_fkey(id)')
          .eq('status', 'approved')
          .gte('check_out', today)
      : null,
    // Admin: the full guest pool. Doubles as the picker list, the set of
    // already-linked accounts, and the requester notes source.
    isAdmin
      ? supabase
          .from('guests')
          .select(
            'id, full_name, linked_profile_id, dietary_notes, allergies, room_preference, things_they_bring, general_notes, profiles:profiles!guests_linked_profile_id_fkey(role)',
          )
          .order('full_name')
      : null,
    isAdmin
      ? supabase
          .from('profiles')
          .select('id, full_name, role')
          .in('role', ['admin', 'family'])
          .order('full_name')
      : null,
    getAllRoomStatuses(supabase, today),
  ])

  // Non-admins see the calendar anonymised, so strip names and notes here
  // rather than in the client: what isn't sent can't be read from the payload.
  const visibleBookings: PanelBooking[] = (bookingsRes.data ?? []).flatMap((b) =>
    b.bed_id
      ? [
          isAdmin
            ? { ...b, bed_id: b.bed_id }
            : {
                ...b,
                bed_id: b.bed_id,
                guest_name: 'Booked',
                guest_id: null,
                profiles: b.profiles ? { full_name: 'Booked' } : null,
              },
        ]
      : [],
  )
  const visibleRequests: PanelRequest[] = (requestsRes.data ?? []).map((r) =>
    isAdmin ? r : { ...r, notes: null, profiles: r.profiles ? { full_name: 'Booked' } : null },
  )
  const allChildren = (childrenRes.data ?? []) as ChildRow[]

  const guestsByRequest: Record<string, BookingGuest[]> = {}
  for (const r of isAdmin ? brgRes.data ?? [] : []) {
    if (!r.guests) continue
    ;(guestsByRequest[r.request_id] ??= []).push({
      guest_id: r.guest_id,
      full_name: r.guests.full_name ?? '(deleted guest)',
      linked_profile_id: r.guests.linked_profile_id ?? null,
      position: r.position ?? 0,
    })
  }
  for (const list of Object.values(guestsByRequest)) list.sort((a, b) => a.position - b.position)

  // Admin-only guest data — the pool is empty for everyone else, so
  // cleaners/family never receive other people's notes.
  const guestPool = guestPoolRes?.data ?? []
  const allGuestsForPicker: PickerGuest[] = guestPool.map((g) => ({
    id: g.id,
    full_name: g.full_name,
    linked: !!g.linked_profile_id,
    role: g.profiles?.role ?? null,
  }))
  const linkedProfileIds = new Set(guestPool.map((g) => g.linked_profile_id).filter(Boolean))
  const linkableProfilesForPicker: LinkableProfile[] = (familyProfilesRes?.data ?? []).filter(
    (p) => !linkedProfileIds.has(p.id),
  )
  const requesterIds = new Set(visibleRequests.map((r) => r.requested_by))
  const requesterGuestNotesById: Record<string, RequesterNotes> = {}
  for (const g of guestPool) {
    if (!g.linked_profile_id || !requesterIds.has(g.linked_profile_id)) continue
    requesterGuestNotesById[g.linked_profile_id] = {
      guest_id: g.id,
      full_name: g.full_name,
      dietary_notes: g.dietary_notes,
      allergies: g.allergies,
      room_preference: g.room_preference,
      things_they_bring: g.things_they_bring,
      general_notes: g.general_notes,
    }
  }

  // Status strip counters
  const tomorrow = addDaysISO(today, 1)
  const visibleRequestIds = new Set(visibleRequests.map((r) => r.id))
  const statusCounts = {
    stayingTonight: visibleBookings.filter((b) => b.check_in <= today && b.check_out > today).length,
    arrivingTomorrow: visibleBookings.filter((b) => b.check_in === tomorrow).length,
    pendingCount: pendingCountRes?.count ?? 0,
    needsBedsCount: (needsBedsRes?.data ?? []).filter((r) => !r.bookings || r.bookings.length === 0)
      .length,
    cotsNeededThisMonth: allChildren.filter(
      (c) => c.sleep_arrangement === 'cot' && visibleRequestIds.has(c.request_id),
    ).length,
  }

  const bedsByRoom = new Map<string, PanelRoom['beds']>()
  for (const b of bedsRes.data ?? []) {
    const list = bedsByRoom.get(b.room_id)
    if (list) list.push(b)
    else bedsByRoom.set(b.room_id, [b])
  }
  const rooms: PanelRoom[] = (roomsRes.data ?? []).map((r) => ({
    ...r,
    floor: r.floor ?? 0,
    beds: bedsByRoom.get(r.id) ?? [],
  }))

  return (
    <HouseClient
      profile={profile}
      isAdmin={isAdmin}
      today={today}
      monthLabel={windowLabel(startISO, endISO)}
      startISO={startISO}
      days={days}
      prevStart={addDaysISO(startISO, -WINDOW_DAYS)}
      nextStart={addDaysISO(startISO, WINDOW_DAYS)}
      thisMonthStart={today}
      rooms={rooms}
      visibleBookings={visibleBookings}
      visibleRequests={visibleRequests}
      allChildren={allChildren}
      templates={templatesRes.data ?? []}
      checks={checksRes.data ?? []}
      requesterGuestNotesById={requesterGuestNotesById}
      guestsByRequest={guestsByRequest}
      allGuestsForPicker={allGuestsForPicker}
      linkableProfilesForPicker={linkableProfilesForPicker}
      statusCounts={statusCounts}
      selectedBookingId={sp.booking ?? null}
      selectedRequestId={sp.request ?? null}
      savedMessage={sp.saved ?? null}
      errorMessage={sp.error ?? null}
      roomStatuses={Object.fromEntries(roomStatuses)}
    />
  )
}
