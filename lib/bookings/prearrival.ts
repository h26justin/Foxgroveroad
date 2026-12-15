import 'server-only'
/**
 * Pre-arrival checklist ticks (admins + cleaners). Server-only; exposed via
 * app/(app)/house/actions.ts and used from /house and /housekeeping.
 */
import { revalidatePath } from 'next/cache'
import { requireRole, STAFF_ROLES } from '@/lib/auth'
import { createTypedClient } from '@/lib/typed-supabase'
import { friendlyError, type ActionResult } from './logic'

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

  revalidatePath('/house')
  revalidatePath('/housekeeping')
  return { ok: true }
}
