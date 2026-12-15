'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireRole, APPROVED_ROLES } from '@/lib/auth'
import { notify } from '@/lib/notify'

export async function postMessage(
  formData: FormData,
): Promise<{ ok?: true; error?: string }> {
  const profile = await requireRole(APPROVED_ROLES)
  const body = String(formData.get('body') ?? '').trim()
  const scopeRaw = String(formData.get('scope') ?? 'general').trim()
  const bookingId = String(formData.get('booking_request_id') ?? '').trim() || null

  if (!body) return { error: 'Type something to post' }
  if (body.length > 2000) return { error: 'Message is too long' }

  const scope = scopeRaw === 'booking' && bookingId ? 'booking' : 'general'

  const supabase = await createClient()
  const { error } = await supabase.from('messages').insert({
    scope,
    booking_request_id: scope === 'booking' ? bookingId : null,
    body,
    author_id: profile.id,
  } as any)
  if (error) return { error: error.message }

  after(() =>
    notifyForMessage({
      authorId: profile.id,
      authorName: profile.full_name ?? 'Someone',
      body,
      bookingId: scope === 'booking' ? bookingId : null,
    }),
  )

  revalidatePath('/chat')
  if (scope === 'booking') revalidatePath('/house')
  return { ok: true }
}

/**
 * Who hears about a new chat message:
 *  - anyone @mentioned by first name or full name (e.g. "@Sam", "@Sam Smith"),
 *  - for a booking thread, the booking's requester and all admins.
 * The author is never notified. Runs inside `after()`.
 */
async function notifyForMessage(msg: {
  authorId: string
  authorName: string
  body: string
  bookingId: string | null
}) {
  try {
    const admin = createAdminClient()
    const preview = msg.body.length > 120 ? `${msg.body.slice(0, 117)}…` : msg.body

    const mentioned = new Set<string>()
    if (msg.body.includes('@')) {
      const { data: people } = await admin
        .from('profiles')
        .select('id, full_name')
        .in('role', [...APPROVED_ROLES])
        .eq('is_deleted', false)
      const text = msg.body.toLowerCase()
      const named = ((people as { id: string; full_name: string | null }[] | null) ?? [])
        .map((p) => {
          const full = p.full_name?.trim().toLowerCase().replace(/\s+/g, ' ') ?? ''
          return { id: p.id, full, first: full.split(' ')[0] }
        })
        .filter((p) => p.full)
      // Full-name mentions first ("@sam smith"). A first-name-only mention
      // ("@sam") notifies only when exactly one approved user has that
      // first name — otherwise it's ambiguous and nobody is pinged.
      const firstCounts = new Map<string, number>()
      for (const p of named) firstCounts.set(p.first, (firstCounts.get(p.first) ?? 0) + 1)
      for (const p of named) {
        if (mentionedIn(text, p.full)) mentioned.add(p.id)
        else if (firstCounts.get(p.first) === 1 && mentionedIn(text, p.first)) mentioned.add(p.id)
      }
      mentioned.delete(msg.authorId)
    }

    const jobs: Promise<void>[] = []
    if (mentioned.size > 0) {
      jobs.push(
        notify({
          userIds: [...mentioned],
          kind: 'chat_mention',
          title: `${msg.authorName} mentioned you`,
          body: preview,
          url: msg.bookingId ? `/house?request=${msg.bookingId}` : '/chat',
        }),
      )
    }

    if (msg.bookingId) {
      const { data: req } = await admin
        .from('booking_requests')
        .select('requested_by')
        .eq('id', msg.bookingId)
        .maybeSingle()
      const requester = (req as { requested_by: string } | null)?.requested_by
      if (requester && requester !== msg.authorId && !mentioned.has(requester)) {
        jobs.push(
          notify({
            userIds: [requester],
            kind: 'chat_booking',
            title: `${msg.authorName} replied about your booking`,
            body: preview,
            url: '/bookings',
          }),
        )
      }
      const { data: admins } = await admin
        .from('profiles')
        .select('id')
        .eq('role', 'admin')
        .eq('is_deleted', false)
      const adminIds = ((admins as { id: string }[] | null) ?? [])
        .map((a) => a.id)
        .filter((id) => id !== msg.authorId && id !== requester && !mentioned.has(id))
      if (adminIds.length > 0) {
        jobs.push(
          notify({
            userIds: adminIds,
            kind: 'chat_booking',
            title: `${msg.authorName} posted on a booking`,
            body: preview,
            url: `/house?request=${msg.bookingId}`,
          }),
        )
      }
    }

    await Promise.allSettled(jobs)
  } catch (err) {
    console.warn('[chat] notify failed:', err)
  }
}

/** True if `@name` appears in `text` and isn't followed by a letter/digit. */
function mentionedIn(text: string, name: string): boolean {
  let from = 0
  const needle = `@${name}`
  for (;;) {
    const i = text.indexOf(needle, from)
    if (i === -1) return false
    // '@' must start the message or follow whitespace, so an email address
    // like "bob@sam.com" isn't read as a mention of Sam.
    const prev = i === 0 ? '' : text.charAt(i - 1)
    const next = text.charAt(i + needle.length)
    if ((prev === '' || /\s/.test(prev)) && !/[\p{L}\p{N}]/u.test(next)) return true
    from = i + 1
  }
}

export async function softDeleteMessage(
  id: string,
): Promise<{ ok?: true; error?: string }> {
  await requireRole(APPROVED_ROLES)
  if (!id) return { error: 'Missing id' }
  const supabase = await createClient()
  // RLS allows update only if author_id = auth.uid() OR is_admin.
  const { error } = await supabase
    .from('messages')
    .update({ deleted_at: new Date().toISOString() } as any)
    .eq('id', id)
  if (error) return { error: error.message }
  revalidatePath('/chat')
  revalidatePath('/house')
  return { ok: true }
}
