import 'server-only'
/**
 * Canonical booking-request actions (approve / decline / cancel / edit /
 * create / delete). Server-only: imported by app/(app)/house/actions.ts,
 * which exposes them as server actions. Every function guards itself with
 * requireRole before touching the database.
 */
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { logAdminAction } from '@/lib/audit'
import { notifyAfter } from '@/lib/notify'
import { formatDateRange } from '@/lib/dates'
import { createTypedClient } from '@/lib/typed-supabase'
import { parseGuestCounts, validateStayDates, type ActionResult } from './logic'

const requireAdmin = () => requireRole(['admin'])

function revalidateBookingViews() {
  revalidatePath('/house')
  revalidatePath('/dashboard')
  revalidatePath('/bookings')
}

// ─── Approve / decline (form actions — they redirect) ────────────────

export async function approveRequest(formData: FormData): Promise<void> {
  const user = await requireAdmin()
  const id = String(formData.get('id') ?? '')
  if (!id) redirect('/house')

  const supabase = await createTypedClient()
  const { data: approved, error } = await supabase
    .from('booking_requests')
    .update({
      status: 'approved',
      decided_at: new Date().toISOString(),
      decided_by: user.id,
    })
    .eq('id', id)
    .eq('status', 'pending')
    .select('requested_by, check_in, check_out')

  if (error) redirect(`/house?error=${encodeURIComponent(error.message)}`)

  for (const row of approved ?? []) {
    notifyAfter({
      userIds: [row.requested_by],
      excludeUserId: user.id,
      kind: 'booking_approved',
      title: 'Your booking is approved',
      body: formatDateRange(row.check_in, row.check_out),
      url: '/bookings',
    })
  }

  await logAdminAction({
    actorId: user.id,
    action: 'booking.approve',
    targetKind: 'booking_request',
    targetId: id,
  })

  revalidateBookingViews()
  // Land back on the request inside the slide-over so the user sees the
  // newly-approved booking with bed-assignment UI ready.
  redirect(`/house?request=${id}&saved=Approved`)
}

export async function declineRequest(formData: FormData): Promise<void> {
  const user = await requireAdmin()
  const id = String(formData.get('id') ?? '')
  const reason = String(formData.get('reason') ?? '').trim() || null
  if (!id) redirect('/house')

  const supabase = await createTypedClient()
  const { data: declined, error } = await supabase
    .from('booking_requests')
    .update({
      status: 'declined',
      admin_notes: reason,
      decided_at: new Date().toISOString(),
      decided_by: user.id,
    })
    .eq('id', id)
    .eq('status', 'pending')
    .select('requested_by, check_in, check_out')

  if (error) redirect(`/house?error=${encodeURIComponent(error.message)}`)

  for (const row of declined ?? []) {
    notifyAfter({
      userIds: [row.requested_by],
      excludeUserId: user.id,
      kind: 'booking_declined',
      title: 'Your booking request was declined',
      body: `${formatDateRange(row.check_in, row.check_out)}${reason ? ` · ${reason}` : ''}`,
      url: '/bookings',
    })
  }

  await logAdminAction({
    actorId: user.id,
    action: 'booking.decline',
    targetKind: 'booking_request',
    targetId: id,
    payload: reason ? { reason } : {},
  })

  revalidateBookingViews()
  redirect('/house?saved=Declined')
}

// ─── Panel actions (return a result) ─────────────────────────────────

/**
 * Cancel an approved booking_request. Sets status='cancelled' and removes
 * the bed-level bookings rows. Differs from declineRequest, which is for
 * still-pending requests.
 */
export async function cancelApprovedBooking(
  requestId: string,
): Promise<ActionResult> {
  const me = await requireAdmin()
  if (!requestId) return { error: 'Missing booking id' }

  const supabase = await createTypedClient()
  const { data: cancelled, error: reqErr } = await supabase
    .from('booking_requests')
    .update({ status: 'cancelled', decided_at: new Date().toISOString() })
    .eq('id', requestId)
    .select('requested_by, check_in, check_out')
  if (reqErr) return { error: reqErr.message }

  const { error: bookErr } = await supabase
    .from('bookings')
    .delete()
    .eq('request_id', requestId)
  if (bookErr) return { error: bookErr.message }

  await logAdminAction({
    actorId: me.id,
    action: 'booking.cancel',
    targetKind: 'booking_request',
    targetId: requestId,
  })

  for (const row of cancelled ?? []) {
    notifyAfter({
      userIds: [row.requested_by],
      excludeUserId: me.id,
      kind: 'booking_cancelled',
      title: 'Your booking was cancelled',
      body: formatDateRange(row.check_in, row.check_out),
      url: '/bookings',
    })
  }

  revalidatePath('/house')
  revalidatePath('/bookings')
  return { ok: true }
}

/**
 * Edit the dates of an approved booking_request. Updates the request AND
 * all of its bed-level bookings, with conflict detection across other
 * bookings on those beds. check_out > check_in (one night = 5th → 6th).
 */
export async function editRequestDates(
  requestId: string,
  newCheckIn: string,
  newCheckOut: string,
): Promise<ActionResult> {
  await requireAdmin()
  if (!requestId) return { error: 'Missing booking id' }
  if (!newCheckIn || !newCheckOut) return { error: 'Missing dates' }
  if (newCheckIn >= newCheckOut) {
    return { error: 'Check-out must be after check-in.' }
  }

  const supabase = await createTypedClient()
  const { data: childBookings, error: cbErr } = await supabase
    .from('bookings')
    .select('id, bed_id')
    .eq('request_id', requestId)
  if (cbErr) return { error: cbErr.message }

  const children = childBookings ?? []
  const bedIds = children.map((b) => b.bed_id).filter((id): id is string => !!id)

  if (bedIds.length > 0) {
    const ours = new Set(children.map((b) => b.id))
    const { data: overlapping, error: confErr } = await supabase
      .from('bookings')
      .select('id, guest_name, beds:beds!bookings_bed_id_fkey(name)')
      .eq('status', 'approved')
      .in('bed_id', bedIds)
      .lt('check_in', newCheckOut)
      .gt('check_out', newCheckIn)
    if (confErr) return { error: confErr.message }
    const conflict = (overlapping ?? []).find((b) => !ours.has(b.id))
    if (conflict) {
      const bedName = conflict.beds?.name ?? 'a bed'
      const who = conflict.guest_name ?? 'another guest'
      return {
        error: `Can't move to those dates — ${who} is already in ${bedName} during that range.`,
      }
    }
  }

  const { error: reqErr } = await supabase
    .from('booking_requests')
    .update({ check_in: newCheckIn, check_out: newCheckOut })
    .eq('id', requestId)
  if (reqErr) return { error: reqErr.message }

  if (children.length > 0) {
    const { error: bErr } = await supabase
      .from('bookings')
      .update({ check_in: newCheckIn, check_out: newCheckOut })
      .eq('request_id', requestId)
    if (bErr) return { error: bErr.message }
  }

  revalidatePath('/house')
  revalidatePath('/bookings')
  return { ok: true }
}

/**
 * Manually create an approved booking on someone's behalf (skips the
 * request-and-approve flow). Fields: requested_by, check_in, check_out,
 * adults, children, notes. Beds are assigned afterwards in the panel.
 */
export async function createBookingForUser(
  formData: FormData,
): Promise<ActionResult<{ request_id?: string }>> {
  const profile = await requireAdmin()

  const requestedBy = String(formData.get('requested_by') ?? '').trim()
  const checkIn = String(formData.get('check_in') ?? '').trim()
  const checkOut = String(formData.get('check_out') ?? '').trim()
  const notes = String(formData.get('notes') ?? '').trim() || null

  if (!requestedBy) return { error: 'Pick a user to book on behalf of' }
  const dateErr = validateStayDates(checkIn, checkOut)
  if (dateErr) return { error: dateErr }
  const counts = parseGuestCounts(
    String(formData.get('adults') ?? '1').trim(),
    String(formData.get('children') ?? '0').trim(),
  )
  if ('error' in counts) return { error: counts.error }

  const supabase = await createTypedClient()
  // Booking on behalf of a deleted or still-pending account would make the
  // booking invisible to them — refuse.
  const { data: target, error: targetErr } = await supabase
    .from('profiles')
    .select('id, role')
    .eq('id', requestedBy)
    .eq('is_deleted', false)
    .single()
  if (targetErr || !target) {
    return { error: 'That user account no longer exists.' }
  }
  if (target.role === 'pending') {
    return { error: 'That user is still awaiting approval.' }
  }

  const { data: row, error: insErr } = await supabase
    .from('booking_requests')
    .insert({
      requested_by: requestedBy,
      check_in: checkIn,
      check_out: checkOut,
      adults: counts.adults,
      children: counts.children,
      notes,
      status: 'approved',
      decided_at: new Date().toISOString(),
      decided_by: profile.id,
    })
    .select('id')
    .single()
  if (insErr || !row) {
    return { error: insErr?.message ?? 'Failed to create booking' }
  }

  notifyAfter({
    userIds: [requestedBy],
    excludeUserId: profile.id,
    kind: 'booking_approved',
    title: 'A booking was added for you',
    body: formatDateRange(checkIn, checkOut),
    url: '/bookings',
  })

  revalidatePath('/house')
  revalidatePath('/bookings')
  return { ok: true, request_id: row.id }
}

/**
 * Permanently delete a cancelled/declined booking_request together with its
 * bed bookings, children rows and pre-arrival checks. Refuses active
 * (pending/approved) bookings — deleting a confirmed stay is too risky.
 */
export async function deleteBookingPermanently(
  requestId: string,
): Promise<ActionResult> {
  const me = await requireAdmin()
  if (!requestId) return { error: 'Missing booking id' }

  const supabase = await createTypedClient()
  const { data: req, error: rErr } = await supabase
    .from('booking_requests')
    .select('id, status')
    .eq('id', requestId)
    .single()
  if (rErr || !req) return { error: rErr?.message ?? 'Booking not found' }
  if (req.status === 'approved' || req.status === 'pending') {
    return {
      error:
        'Cancel or decline this booking first. Only cancelled/declined bookings can be deleted.',
    }
  }

  // Most child tables cascade from booking_requests, but delete
  // explicitly so a table without ON DELETE CASCADE can't block us.
  const wipes = [
    ['bookings', () => supabase.from('bookings').delete().eq('request_id', requestId)],
    [
      'booking_request_children',
      () => supabase.from('booking_request_children').delete().eq('request_id', requestId),
    ],
    [
      'prearrival_checks',
      () => supabase.from('prearrival_checks').delete().eq('booking_request_id', requestId),
    ],
  ] as const
  for (const [table, run] of wipes) {
    const { error } = await run()
    if (error) return { error: `Failed to clear ${table}: ${error.message}` }
  }

  const { error: finalErr } = await supabase
    .from('booking_requests')
    .delete()
    .eq('id', requestId)
  if (finalErr) return { error: finalErr.message }

  await logAdminAction({
    actorId: me.id,
    action: 'booking.delete_permanently',
    targetKind: 'booking_request',
    targetId: requestId,
    payload: { prior_status: req.status },
  })

  revalidatePath('/house')
  revalidatePath('/bookings')
  return { ok: true }
}
