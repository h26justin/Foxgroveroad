import 'server-only'
/**
 * Admin "new booking" flow: create an approved booking together with the
 * guests staying, optionally placing each in a room. Server-only; exposed
 * via app/(app)/house/actions.ts.
 */
import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { createTypedClient } from '@/lib/typed-supabase'
import {
  parseGuestCounts,
  parseGuestSlots,
  validateStayDates,
  type ActionResult,
  type GuestSlot,
} from './logic'
import { assignCanonicalGuestToRoom } from './beds'

const requireAdmin = () => requireRole(['admin'])

/**
 * Create an approved booking with the list of guests staying (admin "new
 * booking" flow). Form: check_in, check_out, adults, children, notes?,
 * guests (JSON: `{ guest_id }` | `{ full_name, link_profile_id? }`, each
 * optionally with `room_id`).
 *
 * New guests are created in one batch; every guest is attached via
 * booking_request_guests; any slot with a room is then auto-assigned to
 * the first free bed there (failures are reported, not fatal).
 */
export async function createBookingWithGuests(
  formData: FormData,
): Promise<
  ActionResult<{
    request_id?: string
    /** Non-fatal: rooms picked per-guest that couldn't be auto-assigned. */
    assignment_failures?: string[]
  }>
> {
  const profile = await requireAdmin()

  const checkIn = String(formData.get('check_in') ?? '').trim()
  const checkOut = String(formData.get('check_out') ?? '').trim()
  const notes = String(formData.get('notes') ?? '').trim() || null

  const dateErr = validateStayDates(checkIn, checkOut)
  if (dateErr) return { error: dateErr }
  const counts = parseGuestCounts(
    String(formData.get('adults') ?? '1').trim(),
    String(formData.get('children') ?? '0').trim(),
  )
  if ('error' in counts) return { error: counts.error }
  const parsed = parseGuestSlots(String(formData.get('guests') ?? '[]'))
  if ('error' in parsed) return { error: parsed.error }
  const slots = parsed.slots

  const supabase = await createTypedClient()

  const existingIds = Array.from(
    new Set(slots.flatMap((s) => (s.kind === 'existing' ? [s.guestId] : []))),
  )
  const newSlots = slots.filter(
    (s): s is Extract<GuestSlot, { kind: 'new' }> => s.kind === 'new',
  )
  const linkProfileIds = Array.from(
    new Set(newSlots.flatMap((s) => (s.linkProfileId ? [s.linkProfileId] : []))),
  )

  // 1) Existing guest ids must all still exist.
  if (existingIds.length > 0) {
    const { data: found } = await supabase
      .from('guests')
      .select('id')
      .in('id', existingIds)
    if (new Set((found ?? []).map((g) => g.id)).size !== existingIds.length) {
      return {
        error: 'One of the picked guests no longer exists. Refresh and try again.',
      }
    }
  }

  // 2) An account can only be linked to one guest.
  if (linkProfileIds.length > 0) {
    const { data: existingLinks } = await supabase
      .from('guests')
      .select('id, full_name')
      .in('linked_profile_id', linkProfileIds)
    const first = existingLinks?.[0]
    if (first) {
      return {
        error: `That account is already linked to guest "${first.full_name}". Pick that guest instead, or unlink first.`,
      }
    }
  }

  // 3) Batch-insert new guests (ids come back in insertion order).
  let createdIds: string[] = []
  if (newSlots.length > 0) {
    const { data: created, error: gErr } = await supabase
      .from('guests')
      .insert(
        newSlots.map((s) => ({
          full_name: s.name,
          linked_profile_id: s.linkProfileId,
          created_by: profile.id,
        })),
      )
      .select('id')
    if (gErr || !created || created.length !== newSlots.length) {
      return {
        error: `Failed to add guests: ${gErr?.message ?? 'unexpected row count'}`,
      }
    }
    createdIds = created.map((g) => g.id)
  }

  // Reassemble guest ids in the original slot order.
  let newIdx = 0
  const resolvedGuestIds = slots.map((s) =>
    s.kind === 'existing' ? s.guestId : createdIds[newIdx++],
  )
  if (resolvedGuestIds.some((id) => !id)) {
    return { error: 'Internal: failed to reconcile new guests' }
  }

  const { data: row, error: insErr } = await supabase
    .from('booking_requests')
    .insert({
      requested_by: profile.id, // the admin who created it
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
  const requestId = row.id

  const { error: joinErr } = await supabase.from('booking_request_guests').insert(
    resolvedGuestIds.map((guestId, i) => ({
      request_id: requestId,
      guest_id: guestId,
      position: i,
    })),
  )
  if (joinErr) {
    // Non-fatal — the booking exists. Surface so admin can retry.
    return {
      error: `Booking created but guests failed to attach: ${joinErr.message}. Add them manually in the panel.`,
    }
  }

  // Chain room assignments; partial success is fine — unassigned guests
  // show up in the panel.
  const assignmentFailures: string[] = []
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i]
    if (!slot.roomId) continue
    const r = await assignCanonicalGuestToRoom(requestId, resolvedGuestIds[i], slot.roomId)
    if (r.error) {
      const label = slot.kind === 'new' ? slot.name : 'a saved guest'
      assignmentFailures.push(`${label}: ${r.error}`)
    }
  }

  revalidatePath('/house')
  revalidatePath('/bookings')
  return {
    ok: true,
    request_id: requestId,
    assignment_failures: assignmentFailures.length > 0 ? assignmentFailures : undefined,
  }
}
