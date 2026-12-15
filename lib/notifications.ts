import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { isMissingSchemaError, type NotificationRow } from '@/lib/types/new-tables'

/**
 * Unread inbox count for the nav bell. Returns 0 if the `notifications`
 * table doesn't exist yet (migration 11 not applied) or the query fails.
 */
export const getUnreadNotificationCount = cache(async (userId: string): Promise<number> => {
  try {
    const supabase = await createClient()
    const { count, error } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('read_at', null)
    if (error) {
      if (!isMissingSchemaError(error)) console.warn('[notifications] count failed:', error.message)
      return 0
    }
    return count ?? 0
  } catch {
    return 0
  }
})

/** The current user's most recent notifications, newest first. */
export async function listNotifications(
  userId: string,
  limit = 100,
): Promise<{ rows: NotificationRow[]; missingTable: boolean }> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('notifications')
    .select('id, user_id, kind, title, body, url, read_at, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) {
    if (isMissingSchemaError(error)) return { rows: [], missingTable: true }
    console.warn('[notifications] list failed:', error.message)
    return { rows: [], missingTable: false }
  }
  return { rows: (data as NotificationRow[] | null) ?? [], missingTable: false }
}
