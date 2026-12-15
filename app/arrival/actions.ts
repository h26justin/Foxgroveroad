'use server'

import { randomBytes } from 'crypto'
import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Admin-only: replace a booking's arrival-packet token so any previously
 * shared link stops working. Returns the new token so the UI can copy the
 * fresh link straight away.
 */
export async function rotateArrivalToken(
  requestId: string,
): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  await requireRole(['admin'])
  if (!requestId || !UUID_RE.test(requestId)) {
    return { ok: false, error: 'Missing booking id' }
  }

  // 24 random bytes → 48 hex chars, the shape the arrival page accepts.
  const token = randomBytes(24).toString('hex')

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('booking_requests')
    .update({ arrival_token: token })
    .eq('id', requestId)
    .eq('status', 'approved')
    .select('id')

  if (error) return { ok: false, error: error.message }
  if (!data || data.length === 0) {
    return { ok: false, error: 'Booking not found or not approved' }
  }

  revalidatePath('/bookings')
  revalidatePath('/house')
  return { ok: true, token }
}
