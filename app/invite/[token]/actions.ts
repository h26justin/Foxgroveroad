'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { findInvite } from '@/lib/gatherings/invite'
import { notifyAfter } from '@/lib/notify'

const optDate = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).transform((v) => v || null)
const optTime = z.union([z.literal(''), z.string().regex(/^\d{2}:\d{2}$/)]).transform((v) => v || null)
const text = (max: number) => z.string().trim().max(max).transform((v) => v || null)
const bool = z.string().transform((v) => v === 'on')

// Only these columns can ever be changed from a public link.
const Schema = z.object({
  rsvp: z.enum(['yes', 'maybe', 'no']),
  diet: text(500),
  arrives_on: optDate,
  arrives_time: optTime,
  arrives_by_flight: bool,
  arrives_detail: text(200),
  leaves_on: optDate,
  leaves_time: optTime,
  leaves_by_flight: bool,
  leaves_detail: text(200),
  needs_taxi: bool,
})

export type RsvpState = { ok?: true; error?: string }

export async function submitRsvp(token: string, _prev: RsvpState, fd: FormData): Promise<RsvpState> {
  const found = await findInvite(String(token))
  if (!found) return { error: 'This invite link no longer works. Ask your host for a new one.' }
  const raw = Object.fromEntries(Object.keys(Schema.shape).map((k) => [k, String(fd.get(k) ?? '')]))
  const p = Schema.safeParse(raw)
  if (!p.success) return { error: raw.rsvp ? 'Please check the dates and times.' : 'Let us know if you can come.' }
  if (p.data.arrives_on && p.data.leaves_on && p.data.leaves_on < p.data.arrives_on) return { error: 'Your leaving date is before you arrive.' }

  const { guest, gathering } = found
  const { error } = await createAdminClient()
    .from('gathering_guests')
    .update({ ...p.data, responded_at: new Date().toISOString() })
    .eq('id', guest.id)
  if (error) {
    console.error('[invite] rsvp failed:', error.message)
    return { error: 'That didn’t save. Please try again.' }
  }
  if (p.data.rsvp !== guest.rsvp) {
    notifyAfter({
      roles: ['admin', 'family'],
      kind: 'rsvp',
      title: `${guest.name} ${{ yes: 'is coming', maybe: 'might come', no: 'can’t come' }[p.data.rsvp]}`,
      body: gathering.name,
      url: `/gatherings/${gathering.id}?tab=guests`,
      tag: `rsvp-${guest.id}`,
    })
  }
  revalidatePath(`/invite/${token}`)
  revalidatePath('/gatherings', 'layout')
  return { ok: true }
}
