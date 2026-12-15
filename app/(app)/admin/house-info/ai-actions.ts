'use server'

import { isMissingSchemaError } from '@/lib/types/new-tables'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireRole } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { aiEnabled, runStructured } from '@/lib/ai/client'
import { getBinCache, nextCollections } from '@/lib/bin-collections'
import { asSettingsMap } from '@/lib/house-settings'
import { formatDate, nightsBetween } from '@/lib/dates'

const NoteSchema = z.object({
  note: z.string().describe('The welcome note, plain text, 80-200 words, no subject line'),
})

const SYSTEM = `You write short, warm welcome notes for relatives staying at a family house. The note goes on their arrival page.
- Plain text, friendly but not gushing, British English. 80-200 words. No subject line, no sign-off name placeholder.
- Mention arrival/departure times, anything relevant for children if there are any, and bin collections that fall during the stay (what to put out and when).
- Use only the facts provided. Do not invent rules, codes or amenities. Do not repeat the wifi password (the page shows it separately).`

export async function draftWelcomeNote(
  bookingRequestId: string,
): Promise<{ ok: true; note: string } | { ok: false; error: string }> {
  const me = await requireRole(['admin'])
  if (!(await aiEnabled())) return { ok: false, error: 'AI drafting is turned off.' }
  if (!/^[0-9a-f-]{36}$/i.test(bookingRequestId)) return { ok: false, error: 'Pick a booking.' }

  const supabase = await createClient()
  const [bookingRes, childrenRes, settingsRes, bins] = await Promise.all([
    supabase
      .from('booking_requests')
      .select('id, check_in, check_out, adults, children, notes, requester:profiles!booking_requests_requested_by_fkey(full_name)')
      .eq('id', bookingRequestId)
      .maybeSingle(),
    supabase.from('booking_request_children').select('age_band, sleep_arrangement').eq('request_id', bookingRequestId),
    supabase.from('house_settings').select('key, value'),
    getBinCache().catch(() => null),
  ])
  const b = bookingRes.data as
    | { check_in: string; check_out: string; adults: number; children: number; notes: string | null; requester: { full_name: string } | null }
    | null
  if (!b) return { ok: false, error: 'Booking not found.' }

  const settings = asSettingsMap((settingsRes.data as { key: string; value: string }[] | null) ?? [])
  const kids = (childrenRes.data as { age_band: string; sleep_arrangement: string }[] | null) ?? []
  const binsDuringStay = bins
    ? nextCollections(bins.events, 20, b.check_in).filter((g) => g.date <= b.check_out)
    : []

  const facts = [
    `Guest: ${b.requester?.full_name?.split(' ')[0] ?? 'guest'}`,
    `Stay: ${formatDate(b.check_in)} to ${formatDate(b.check_out)} (${nightsBetween(b.check_in, b.check_out)} nights)`,
    `Adults: ${b.adults}; children: ${b.children}${kids.length ? ` (${kids.map((k) => `${k.age_band}, sleeping ${k.sleep_arrangement}`).join('; ')})` : ''}`,
    b.notes ? `Guest's booking notes: ${b.notes.slice(0, 1000)}` : null,
    `Check-in from: ${settings.check_in_time || '3pm'}; check-out by: ${settings.check_out_time || '11am'}`,
    settings.address ? `Address: ${settings.address}` : null,
    settings.fridge_notes ? `Kitchen/fridge notes: ${settings.fridge_notes}` : null,
    settings.arrival_notes ? `Current general arrival notes: ${settings.arrival_notes}` : null,
    binsDuringStay.length
      ? `Bin collections during the stay: ${binsDuringStay.map((g) => `${formatDate(g.date)}: ${g.services.join(', ')} (put out the night before)`).join('; ')}`
      : 'No bin collections during the stay.',
  ]
    .filter(Boolean)
    .join('\n')

  const res = await runStructured({
    feature: 'welcome_note',
    userId: me.id,
    schema: NoteSchema,
    system: SYSTEM,
    content: `Write the welcome note from these facts:\n${facts}`,
    effort: 'low',
    maxTokens: 2048,
  })
  if (!res.ok) return { ok: false, error: res.reason === 'disabled' ? 'AI drafting is turned off.' : res.reason }
  return { ok: true, note: res.data.note.trim().slice(0, 2000) }
}

/**
 * Save the (edited) draft as this booking's personal welcome note
 * (booking_requests.arrival_note, added by db/11_improvements.sql). It is
 * shown only on that booking's arrival packet — never on other guests'.
 */
export async function saveWelcomeNote(
  bookingRequestId: string,
  text: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireRole(['admin'])
  if (!/^[0-9a-f-]{36}$/i.test(String(bookingRequestId))) return { ok: false, error: 'Pick a booking first.' }
  const value = String(text ?? '').trim().slice(0, 2000) || null
  const supabase = await createClient()
  const { error } = await supabase
    .from('booking_requests')
    .update({ arrival_note: value } as never)
    .eq('id', bookingRequestId)
  if (error) {
    if (isMissingSchemaError(error)) {
      return { ok: false, error: 'Per-booking notes need db/11_improvements.sql to be applied first.' }
    }
    return { ok: false, error: error.message }
  }
  revalidatePath('/admin/house-info')
  return { ok: true }
}
