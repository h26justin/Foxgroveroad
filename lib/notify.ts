import 'server-only'
import { after } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendPushToUsers } from '@/lib/push'
import { sendEmail } from '@/lib/email'
import { isMissingSchemaError } from '@/lib/types/new-tables'
import type { Role } from '@/lib/auth'

/**
 * Notification kinds. Free-form text in the DB; these are the ones the app
 * emits today. Used by the inbox for icons / grouping.
 */
export type NotificationKind =
  | 'booking_request'
  | 'booking_approved'
  | 'booking_declined'
  | 'booking_cancelled'
  | 'announcement'
  | 'chat_mention'
  | 'chat_booking'
  | 'task'
  | 'signup'
  | 'issue'
  | 'expense'
  | (string & {})

export type NotifyOptions = {
  /** Explicit recipients. */
  userIds?: string[]
  /** Every approved, non-deleted user with one of these roles. */
  roles?: Role[]
  kind: NotificationKind
  title: string
  body?: string
  /** In-app path, e.g. `/bookings/123`. */
  url?: string
  /** Push tag: notifications sharing a tag replace each other on a device. */
  tag?: string
  /** Usually the actor — never notify someone about their own action. */
  excludeUserId?: string | null
}

/**
 * Deliver a notification to its recipients through every channel:
 *   1. a `notifications` row per user (the in-app inbox),
 *   2. web push to every subscribed device,
 *   3. email, only for users with user_feature_prefs.email_notifications.
 *
 * Never throws: a notification failure must never break the action that
 * triggered it. Prefer `notifyAfter()` from server actions so the response
 * isn't held up.
 */
export async function notify(opts: NotifyOptions): Promise<void> {
  try {
    const admin = createAdminClient()
    const recipients = await resolveRecipients(admin, opts)
    if (recipients.length === 0) return

    const body = opts.body ?? ''
    const url = opts.url ? normalisePath(opts.url) : undefined

    const inbox = (async () => {
      const { error } = await admin.from('notifications').insert(
        recipients.map((user_id) => ({
          user_id,
          kind: opts.kind,
          title: opts.title,
          body: opts.body ?? null,
          url: url ?? null,
        })),
      )
      if (error && !isMissingSchemaError(error)) {
        console.warn('[notify] inbox insert failed:', error.message)
      }
    })()

    const push = sendPushToUsers(recipients, {
      title: opts.title,
      body,
      url,
      // Unique per notification so the OS doesn't collapse e.g. two
      // booking requests into one; callers can pass a stable tag to dedupe.
      tag: opts.tag ?? `${opts.kind}-${Date.now()}`,
    })

    const email = sendEmailMirror(admin, recipients, {
      title: opts.title,
      body,
      url,
    })

    const results = await Promise.allSettled([inbox, push, email])
    for (const r of results) {
      if (r.status === 'rejected') console.warn('[notify] channel failed:', r.reason)
    }
  } catch (err) {
    console.warn('[notify] failed:', err)
  }
}

/**
 * Schedule `notify()` to run after the response is sent. Safe to call from
 * server actions and route handlers; callers never block on push/email.
 */
export function notifyAfter(opts: NotifyOptions): void {
  try {
    after(() => notify(opts))
  } catch {
    // Outside a request scope (scripts, tests): just fire and forget.
    void notify(opts)
  }
}

/**
 * @deprecated use `notify()` / `notifyAfter()`.
 */
export async function notifyUsers(
  userIds: string[],
  payload: { title: string; body: string; url?: string; tag?: string },
): Promise<void> {
  await notify({
    userIds,
    kind: 'general',
    tag: payload.tag,
    title: payload.title,
    body: payload.body,
    url: payload.url,
  })
}

type AdminClient = ReturnType<typeof createAdminClient>

async function resolveRecipients(admin: AdminClient, opts: NotifyOptions): Promise<string[]> {
  const ids = new Set<string>(opts.userIds?.filter(Boolean) ?? [])

  if (opts.roles && opts.roles.length > 0) {
    const roles = opts.roles.filter((r) => r !== 'pending')
    if (roles.length > 0) {
      const { data, error } = await admin
        .from('profiles')
        .select('id')
        .in('role', roles)
        .eq('is_deleted', false)
      if (error) console.warn('[notify] role lookup failed:', error.message)
      for (const row of (data as { id: string }[] | null) ?? []) ids.add(row.id)
    }
  }

  if (opts.excludeUserId) ids.delete(opts.excludeUserId)
  return [...ids]
}

async function sendEmailMirror(
  admin: AdminClient,
  userIds: string[],
  payload: { title: string; body: string; url?: string },
): Promise<void> {
  if (!process.env.RESEND_API_KEY) return

  const { data: prefs, error } = await admin
    .from('user_feature_prefs')
    .select('user_id')
    .in('user_id', userIds)
    .eq('email_notifications', true)
  if (error) {
    console.warn('[notify] prefs lookup failed:', error.message)
    return
  }
  const optedIn = new Set(((prefs as { user_id: string }[] | null) ?? []).map((r) => r.user_id))
  if (optedIn.size === 0) return

  const emails = await lookupEmails(admin, optedIn)
  if (emails.length === 0) return

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://foxgroveroad.vercel.app').replace(/\/$/, '')
  const linkUrl = payload.url ? `${siteUrl}${payload.url}` : siteUrl
  const subject = `[Foxgrove Road] ${payload.title}`
  const text = `${payload.body ? `${payload.body}\n\n` : ''}Open in app: ${linkUrl}\n\n— Foxgrove Road\nManage email preferences in Settings → Features.`
  const font = "font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif;"
  const html = `
    <p style="${font} font-size: 15px; color: #2a261f; line-height: 1.5;"><strong>${escapeHtml(payload.title)}</strong></p>
    ${payload.body ? `<p style="${font} font-size: 14px; color: #2a261f; line-height: 1.5;">${escapeHtml(payload.body)}</p>` : ''}
    <p style="${font} font-size: 14px;"><a href="${escapeHtml(linkUrl)}" style="color: #1e40af;">Open in app</a></p>
    <hr style="border: none; border-top: 1px solid #ddd; margin-top: 24px;">
    <p style="${font} font-size: 11px; color: #888;">— Foxgrove Road. Manage email preferences in Settings → Features.</p>
  `

  // One email per recipient so addresses aren't disclosed to each other.
  const results = await Promise.allSettled(
    emails.map((to) => sendEmail({ to, subject, text, html })),
  )
  const failed = results.filter((r) => r.status === 'rejected' || !r.value.ok).length
  if (failed > 0) console.warn(`[notify] ${failed}/${emails.length} email(s) failed`)
}

/**
 * Resolve auth emails for a set of user ids. A household has a handful of
 * users, so one paginated listUsers() call beats N getUserById() calls.
 * Falls back to parallel getUserById() for any ids not found.
 */
async function lookupEmails(admin: AdminClient, ids: Set<string>): Promise<string[]> {
  const found = new Map<string, string>()
  try {
    for (let page = 1; page <= 5 && found.size < ids.size; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
      if (error) break
      for (const u of data.users) {
        if (ids.has(u.id) && u.email) found.set(u.id, u.email)
      }
      if (data.users.length < 200) break
    }
  } catch (err) {
    console.warn('[notify] listUsers failed:', err)
  }

  const missing = [...ids].filter((id) => !found.has(id))
  if (missing.length > 0) {
    const results = await Promise.allSettled(missing.map((id) => admin.auth.admin.getUserById(id)))
    results.forEach((r, i) => {
      const email = r.status === 'fulfilled' ? r.value.data?.user?.email : undefined
      if (email) found.set(missing[i], email)
    })
  }
  return [...found.values()]
}

function normalisePath(url: string): string {
  // Only in-app paths; never an absolute URL from user input.
  if (!url.startsWith('/') || url.startsWith('//')) return `/${url.replace(/^\/+/, '')}`
  return url
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
