import 'server-only'
/**
 * Canonical actions for a booking's guest list (booking_request_guests).
 * Server-only; exposed via app/(app)/house/actions.ts.
 */
import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { createTypedClient, type TypedClient } from '@/lib/typed-supabase'
import { isDuplicateError, nextPosition, type ActionResult } from './logic'
import { assignCanonicalGuestToRoom } from './beds'

const requireAdmin = () => requireRole(['admin'])

async function nextGuestPosition(supabase: TypedClient, requestId: string) {
  const { data } = await supabase
    .from('booking_request_guests')
    .select('position')
    .eq('request_id', requestId)
    .order('position', { ascending: false })
    .limit(1)
  return nextPosition(data)
}

/**
 * Add a guest to a booking's guest list — a saved guest (`guest_id`) or a
 * new one auto-created from `full_name` (optionally linked to an account
 * via `link_profile_id`). With `room_id`, also assigns them to the first
 * free bed in that room; a full room is reported as `warning`, not error.
 */
export async function addGuestToBookingList(
  formData: FormData,
): Promise<ActionResult<{ warning?: string; assigned_bed_id?: string }>> {
  const profile = await requireAdmin()

  const requestId = String(formData.get('request_id') ?? '').trim()
  const guestIdInput = String(formData.get('guest_id') ?? '').trim()
  const fullName = String(formData.get('full_name') ?? '').trim()
  const linkProfileId = String(formData.get('link_profile_id') ?? '').trim() || null
  const roomId = String(formData.get('room_id') ?? '').trim() || null

  if (!requestId) return { error: 'Missing booking id' }
  if (!guestIdInput && !fullName) {
    return { error: 'Pick a saved guest or type a new name' }
  }

  const supabase = await createTypedClient()
  let guestId = guestIdInput

  if (!guestId) {
    if (fullName.length > 200) return { error: 'Name is too long' }
    if (linkProfileId) {
      const { data: existing } = await supabase
        .from('guests')
        .select('id, full_name')
        .eq('linked_profile_id', linkProfileId)
        .maybeSingle()
      if (existing) {
        return {
          error: `That account is already linked to "${existing.full_name}". Pick that guest instead.`,
        }
      }
    }
    const { data: created, error: cErr } = await supabase
      .from('guests')
      .insert({
        full_name: fullName,
        linked_profile_id: linkProfileId,
        created_by: profile.id,
      })
      .select('id')
      .single()
    if (cErr || !created) return { error: cErr?.message ?? 'Failed to add guest' }
    guestId = created.id
  }

  const { error: joinErr } = await supabase.from('booking_request_guests').insert({
    request_id: requestId,
    guest_id: guestId,
    position: await nextGuestPosition(supabase, requestId),
  })
  if (joinErr) {
    if (isDuplicateError(joinErr.message)) {
      return { error: 'That guest is already on this booking.' }
    }
    return { error: joinErr.message }
  }

  let assigned_bed_id: string | undefined
  let warning: string | undefined
  if (roomId) {
    const assignRes = await assignCanonicalGuestToRoom(requestId, guestId, roomId)
    if (assignRes.error) warning = assignRes.error
    else assigned_bed_id = assignRes.bed_id
  }

  revalidatePath('/house')
  return { ok: true, warning, assigned_bed_id }
}

/**
 * Undo for removeGuestFromBookingList: re-inserts the join row only (bed
 * assignments are not restored — the undo toast says so).
 */
export async function restoreGuestToBookingList(
  requestId: string,
  guestId: string,
): Promise<ActionResult> {
  await requireAdmin()
  if (!requestId || !guestId) return { error: 'Missing details' }

  const supabase = await createTypedClient()
  const { error } = await supabase.from('booking_request_guests').insert({
    request_id: requestId,
    guest_id: guestId,
    position: await nextGuestPosition(supabase, requestId),
  })
  if (error) {
    // Already restored — treat as success.
    if (isDuplicateError(error.message)) return { ok: true }
    return { error: error.message }
  }
  revalidatePath('/house')
  return { ok: true }
}

/**
 * Remove a canonical guest from a booking's guest list, deleting any bed
 * bookings they hold on it.
 */
export async function removeGuestFromBookingList(
  requestId: string,
  guestId: string,
): Promise<ActionResult> {
  await requireAdmin()
  if (!requestId || !guestId) return { error: 'Missing details' }

  const supabase = await createTypedClient()
  const { error: bedErr } = await supabase
    .from('bookings')
    .delete()
    .eq('request_id', requestId)
    .eq('guest_id', guestId)
  if (bedErr) return { error: `Failed to clear beds: ${bedErr.message}` }

  const { error: joinErr } = await supabase
    .from('booking_request_guests')
    .delete()
    .eq('request_id', requestId)
    .eq('guest_id', guestId)
  if (joinErr) return { error: joinErr.message }

  revalidatePath('/house')
  return { ok: true }
}
