/**
 * Canonical bed-level booking actions: calendar drag, panel pill moves,
 * canonical-guest bed assignment, legacy free-text pills and the
 * pre-arrival checklist. Server-only; exposed via app/(app)/house/actions.ts.
 */
import { revalidatePath } from 'next/cache'
import { ForbiddenError, requireRole, STAFF_ROLES } from '@/lib/auth'
import { createTypedClient } from '@/lib/typed-supabase'
import {
  chooseBedForMove,
  conflictingBedIds,
  friendlyError,
  type ActionResult,
} from './logic'

const requireAdmin = () => requireRole(['admin'])

function revalidateBeds() {
  revalidatePath('/house')
}

/**
 * Move a booking to a different room and/or date range (calendar drag).
 * Picks a free bed in the target room — the current bed if staying put,
 * else one of the same type, else any. Returns { error } on conflict.
 */
export async function moveBookingToRoomAndDates(
  bookingId: string,
  newRoomId: string,
  newCheckIn: string,
  newCheckOut: string,
): Promise<ActionResult> {
  // Non-admins can see (and therefore try to drag) the calendar; answer
  // with a message rather than throwing into the client transition.
  try {
    await requireAdmin()
  } catch (e) {
    if (e instanceof ForbiddenError) return { error: 'Only admins can move bookings.' }
    throw e
  }

  if (!bookingId || !newRoomId || !newCheckIn || !newCheckOut) {
    return { error: 'Missing details' }
  }
  if (newCheckIn >= newCheckOut) {
    return { error: 'Check-in must be before check-out.' }
  }

  const supabase = await createTypedClient()
  const { data: booking, error: bookingErr } = await supabase
    .from('bookings')
    .select('id, bed_id, request_id, beds:beds!bookings_bed_id_fkey(room_id, bed_type)')
    .eq('id', bookingId)
    .single()
  if (bookingErr || !booking) {
    return { error: bookingErr?.message ?? 'Booking not found' }
  }

  const { data: candidates, error: bedsErr } = await supabase
    .from('beds')
    .select('id, bed_type')
    .eq('room_id', newRoomId)
  if (bedsErr) return { error: bedsErr.message }
  if (!candidates || candidates.length === 0) {
    return { error: 'No beds in the target room.' }
  }

  const { data: overlapping } = await supabase
    .from('bookings')
    .select('bed_id, request_id')
    .eq('status', 'approved')
    .in('bed_id', candidates.map((b) => b.id))
    .lt('check_in', newCheckOut)
    .gt('check_out', newCheckIn)
    .neq('id', bookingId)

  const chosenBedId = chooseBedForMove({
    candidates,
    blocked: conflictingBedIds(overlapping ?? [], booking.request_id),
    currentRoomId: booking.beds?.room_id ?? null,
    currentBedId: booking.bed_id,
    currentBedType: booking.beds?.bed_type ?? null,
    targetRoomId: newRoomId,
  })
  if (!chosenBedId) {
    return {
      error:
        'No free bed in that room for those dates — another booking already overlaps.',
    }
  }

  const { error: updateErr } = await supabase
    .from('bookings')
    .update({ bed_id: chosenBedId, check_in: newCheckIn, check_out: newCheckOut })
    .eq('id', bookingId)
  if (updateErr) return { error: updateErr.message }

  revalidateBeds()
  revalidatePath('/dashboard')
  return { ok: true }
}

/**
 * Move a guest pill (a `bookings` row) to another bed. Pre-checks for a
 * conflict so the UI gets a clean message instead of the DB trigger's.
 */
export async function movePillToBed(
  bookingId: string,
  newBedId: string,
): Promise<ActionResult> {
  await requireAdmin()
  if (!bookingId || !newBedId) return { error: 'Missing ids' }

  const supabase = await createTypedClient()
  const { data: booking, error: bookingErr } = await supabase
    .from('bookings')
    .select('id, bed_id, check_in, check_out')
    .eq('id', bookingId)
    .single()
  if (bookingErr || !booking) {
    return { error: friendlyError(bookingErr?.message ?? 'Booking not found') }
  }
  if (booking.bed_id === newBedId) return { ok: true }

  const { data: conflicts } = await supabase
    .from('bookings')
    .select('id, guest_name')
    .eq('bed_id', newBedId)
    .eq('status', 'approved')
    .lt('check_in', booking.check_out)
    .gt('check_out', booking.check_in)
    .neq('id', bookingId)
  const occupant = conflicts?.[0]
  if (occupant) {
    return {
      error: `That bed is already taken by ${occupant.guest_name || 'another guest'} on those dates.`,
    }
  }

  const { error } = await supabase
    .from('bookings')
    .update({ bed_id: newBedId })
    .eq('id', bookingId)
  if (error) return { error: friendlyError(error.message) }

  revalidateBeds()
  return { ok: true }
}

/**
 * Legacy free-text pill: put `guestName` in the first free guest bed
 * (non-owner bedroom) for the request's dates.
 */
export async function addGuestToFirstAvailableBed(
  requestId: string,
  guestName: string,
): Promise<ActionResult> {
  const profile = await requireAdmin()
  if (!requestId || !guestName) return { error: 'Missing details' }

  const supabase = await createTypedClient()
  const { data: req } = await supabase
    .from('booking_requests')
    .select('id, requested_by, check_in, check_out')
    .eq('id', requestId)
    .single()
  if (!req) return { error: 'Booking request not found' }

  const [{ data: allBeds }, { data: occupied }] = await Promise.all([
    supabase
      .from('beds')
      .select('id, rooms!inner(id, is_owner_room, room_type)')
      .eq('rooms.is_owner_room', false)
      .eq('rooms.room_type', 'bedroom')
      .order('name'),
    supabase
      .from('bookings')
      .select('bed_id')
      .eq('status', 'approved')
      .lt('check_in', req.check_out)
      .gt('check_out', req.check_in),
  ])

  const occupiedSet = new Set((occupied ?? []).map((b) => b.bed_id))
  const freeBed = (allBeds ?? []).find((b) => !occupiedSet.has(b.id))
  if (!freeBed) {
    return {
      error:
        'No free guest beds for these dates. Move someone off a bed first, or drag this guest into the Master Bedroom manually.',
    }
  }

  const { error } = await supabase.from('bookings').insert({
    bed_id: freeBed.id,
    request_id: requestId,
    requested_by: req.requested_by,
    guest_name: guestName,
    check_in: req.check_in,
    check_out: req.check_out,
    status: 'approved',
    approved_at: new Date().toISOString(),
    approved_by: profile.id,
  })
  if (error) return { error: friendlyError(error.message) }

  revalidateBeds()
  return { ok: true }
}

export async function renameGuest(
  bookingId: string,
  newName: string,
): Promise<ActionResult> {
  await requireAdmin()
  if (!bookingId || !newName) return { error: 'Missing details' }

  const supabase = await createTypedClient()
  const { error } = await supabase
    .from('bookings')
    .update({ guest_name: newName })
    .eq('id', bookingId)
  if (error) return { error: friendlyError(error.message) }

  revalidateBeds()
  return { ok: true }
}

export async function removeGuest(bookingId: string): Promise<ActionResult> {
  await requireAdmin()
  if (!bookingId) return { error: 'Missing booking id' }

  const supabase = await createTypedClient()
  const { error } = await supabase.from('bookings').delete().eq('id', bookingId)
  if (error) return { error: friendlyError(error.message) }

  revalidateBeds()
  return { ok: true }
}

/**
 * Assign a canonical guest from the booking's guest list to a bed. Creates
 * a `bookings` row with guest_id plus a guest_name snapshot. If the guest
 * already has a bed on this booking they are moved, not duplicated.
 */
export async function assignCanonicalGuestToBed(
  requestId: string,
  guestId: string,
  bedId: string,
): Promise<ActionResult> {
  const profile = await requireAdmin()
  if (!requestId || !guestId || !bedId) return { error: 'Missing details' }

  const supabase = await createTypedClient()
  const [reqRes, guestRes] = await Promise.all([
    supabase
      .from('booking_requests')
      .select('id, requested_by, check_in, check_out')
      .eq('id', requestId)
      .single(),
    supabase.from('guests').select('id, full_name').eq('id', guestId).single(),
  ])
  const req = reqRes.data
  const guest = guestRes.data
  if (reqRes.error || !req) return { error: 'Booking request not found' }
  if (guestRes.error || !guest) {
    return { error: 'Guest not found — refresh and try again' }
  }

  // UX guard (RLS + trigger enforce it too): bed must be free of OTHER
  // bookings on these dates.
  const [{ data: conflicts }, { data: existingForGuest }] = await Promise.all([
    supabase
      .from('bookings')
      .select('id, request_id')
      .eq('bed_id', bedId)
      .eq('status', 'approved')
      .lt('check_in', req.check_out)
      .gt('check_out', req.check_in),
    supabase
      .from('bookings')
      .select('id, bed_id')
      .eq('request_id', requestId)
      .eq('guest_id', guestId)
      .eq('status', 'approved'),
  ])
  if ((conflicts ?? []).some((b) => b.request_id !== requestId)) {
    return { error: 'That bed is occupied by another booking on these dates.' }
  }

  const current = existingForGuest ?? []
  if (current.length > 0) {
    if (current.some((b) => b.bed_id === bedId)) return { ok: true }
    const { error: updErr } = await supabase
      .from('bookings')
      .update({ bed_id: bedId })
      .eq('id', current[0].id)
    if (updErr) return { error: updErr.message }
    revalidateBeds()
    return { ok: true }
  }

  const { error: insErr } = await supabase.from('bookings').insert({
    bed_id: bedId,
    request_id: requestId,
    requested_by: req.requested_by,
    guest_id: guestId,
    guest_name: guest.full_name, // snapshot
    check_in: req.check_in,
    check_out: req.check_out,
    status: 'approved',
    approved_at: new Date().toISOString(),
    approved_by: profile.id,
  })
  if (insErr) return { error: insErr.message }

  revalidateBeds()
  return { ok: true }
}

/**
 * Put a canonical guest in the first free bed of a room for the booking's
 * dates ("one-submit" path when admin doesn't care which bed). Returns the
 * picked bed id.
 */
export async function assignCanonicalGuestToRoom(
  requestId: string,
  guestId: string,
  roomId: string,
): Promise<ActionResult<{ bed_id?: string }>> {
  await requireAdmin()
  if (!requestId || !guestId || !roomId) return { error: 'Missing details' }

  const supabase = await createTypedClient()
  const [{ data: req, error: reqErr }, { data: beds, error: bedsErr }] =
    await Promise.all([
      supabase
        .from('booking_requests')
        .select('check_in, check_out')
        .eq('id', requestId)
        .single(),
      supabase.from('beds').select('id, bed_type').eq('room_id', roomId),
    ])
  if (reqErr || !req) return { error: 'Booking not found' }
  if (bedsErr) return { error: bedsErr.message }
  if (!beds || beds.length === 0) return { error: 'No beds in that room' }

  // Bookings under the SAME request don't count — admin may shuffle their
  // own guests around (same-guest-same-bed is a no-op further down).
  const { data: conflicts } = await supabase
    .from('bookings')
    .select('bed_id')
    .eq('status', 'approved')
    .in('bed_id', beds.map((b) => b.id))
    .lt('check_in', req.check_out)
    .gt('check_out', req.check_in)
    .neq('request_id', requestId)

  const occupied = new Set((conflicts ?? []).map((c) => c.bed_id))
  const freeBed = beds.find((b) => !occupied.has(b.id))
  if (!freeBed) {
    return {
      error:
        'No free beds in that room for these dates — another booking already overlaps.',
    }
  }

  const r = await assignCanonicalGuestToBed(requestId, guestId, freeBed.id)
  if (r.error) return r
  return { ok: true, bed_id: freeBed.id }
}

/** Tick / untick a pre-arrival checklist item (admins and cleaners). */
export async function togglePrearrivalCheck(
  requestId: string,
  templateId: string,
  roomId: string,
  shouldCheck: boolean,
): Promise<ActionResult> {
  const profile = await requireRole(STAFF_ROLES)
  if (!requestId || !templateId) return { error: 'Missing details' }

  const supabase = await createTypedClient()
  const { error } = shouldCheck
    ? await supabase.from('prearrival_checks').upsert(
        {
          booking_request_id: requestId,
          template_id: templateId,
          room_id: roomId,
          checked_by: profile.id,
        },
        { onConflict: 'booking_request_id,template_id' },
      )
    : await supabase
        .from('prearrival_checks')
        .delete()
        .eq('booking_request_id', requestId)
        .eq('template_id', templateId)
  if (error) return { error: friendlyError(error.message) }

  revalidateBeds()
  revalidatePath('/housekeeping')
  return { ok: true }
}
