import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Gathering, GatheringGuest } from '@/lib/types/gatherings'
import { GATHERING_COLS, GUEST_COLS } from './data'
import { addDays } from './logic'

/**
 * Resolve an invite token. The token is the only credential, so everything
 * public goes through here. Links stop working 2 days after the gathering, or
 * when the gatherings feature is switched off.
 */
export async function findInvite(token: string): Promise<{ guest: GatheringGuest; gathering: Gathering } | null> {
  if (!/^[a-f0-9]{48}$/.test(token)) return null
  const admin = createAdminClient()
  const [guestRes, flagRes] = await Promise.all([
    admin.from('gathering_guests').select(GUEST_COLS).eq('invite_token', token).maybeSingle(),
    admin.from('feature_flags').select('enabled').eq('name', 'gatherings').maybeSingle(),
  ])
  if (!guestRes.data || flagRes.data?.enabled === false) return null
  const guest = guestRes.data as GatheringGuest
  const { data } = await admin.from('gatherings').select(GATHERING_COLS).eq('id', guest.gathering_id).maybeSingle()
  const gathering = data as Gathering | null
  if (!gathering || addDays(gathering.ends_on, 2) < new Date().toISOString().slice(0, 10)) return null
  return { guest, gathering }
}
