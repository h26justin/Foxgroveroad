'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { requireRole, APPROVED_ROLES } from '@/lib/auth'

/** Mark one of the caller's notifications read. RLS limits updates to own rows. */
export async function markNotificationRead(id: string): Promise<{ ok?: true; error?: string }> {
  const profile = await requireRole(APPROVED_ROLES)
  if (!id) return { error: 'Missing id' }
  const supabase = await createClient()
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', profile.id)
    .is('read_at', null)
  if (error) return { error: error.message }
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** Mark every unread notification for the caller as read. */
export async function markAllNotificationsRead(): Promise<{ ok?: true; error?: string }> {
  const profile = await requireRole(APPROVED_ROLES)
  const supabase = await createClient()
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', profile.id)
    .is('read_at', null)
  if (error) return { error: error.message }
  revalidatePath('/', 'layout')
  return { ok: true }
}
