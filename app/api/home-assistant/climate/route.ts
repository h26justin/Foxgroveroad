import { timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { loadClimate } from '@/lib/climate-data'

/**
 * Home Assistant calls OUT to this endpoint; nothing connects in to the house
 * and no Home Assistant login is stored here. See docs/HOME_ASSISTANT.md.
 *
 *   GET   → { enabled, entities, commands }   what to do now
 *   POST  { done: id }                        a command was carried out
 *   POST  { readings: [{ entity_id, temperature }] }
 */
export const dynamic = 'force-dynamic'

function authorised(req: Request): boolean {
  const secret = process.env.HOME_ASSISTANT_TOKEN
  if (!secret || secret.length < 32) return false
  const got = Buffer.from(req.headers.get('authorization') ?? '')
  const want = Buffer.from(`Bearer ${secret}`)
  return got.length === want.length && timingSafeEqual(got, want)
}

export async function GET(req: Request) {
  if (!authorised(req)) return new Response('Unauthorized', { status: 401 })
  const admin = createAdminClient()
  const c = await loadClimate(admin)
  if (!c.ok) return Response.json({ error: c.error }, { status: 503 })
  await admin.from('climate_settings').update({ last_seen_at: new Date().toISOString() }).eq('id', 'singleton')
  return Response.json({
    enabled: c.active,
    entities: [...new Set(c.rooms.filter((r) => r.enabled).flatMap((r) => [r.heat_entity, r.cool_entity]).filter(Boolean))],
    commands: c.commands.map((x) => ({ id: x.id, entity_id: x.entity_id, hvac_mode: x.hvac_mode, temperature: x.temperature })),
  })
}

const Body = z.union([
  z.object({ done: z.string().min(1).max(200) }),
  z.object({
    readings: z.array(z.object({ entity_id: z.string().max(200), temperature: z.number().min(-40).max(80) })).max(100),
  }),
])

export async function POST(req: Request) {
  if (!authorised(req)) return new Response('Unauthorized', { status: 401 })
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Invalid body' }, { status: 400 })
  const admin = createAdminClient()
  const c = await loadClimate(admin)
  if (!c.ok) return Response.json({ error: c.error }, { status: 503 })

  if ('done' in parsed.data) {
    // Only commands that are due right now can be acknowledged.
    const id = parsed.data.done
    const cmd = c.commands.find((x) => x.id === id)
    if (!cmd) return Response.json({ ok: true, ignored: true })
    const { error } = await admin.from('climate_log').upsert(
      {
        command_id: cmd.id,
        room_id: cmd.room_id,
        stay_key: cmd.stay_key,
        action: cmd.action,
        entity_id: cmd.entity_id,
        temperature: cmd.temperature,
      },
      { onConflict: 'command_id', ignoreDuplicates: true },
    )
    if (error) return Response.json({ error: 'Could not save' }, { status: 500 })
    return Response.json({ ok: true })
  }

  const now = new Date().toISOString()
  const temps = new Map(parsed.data.readings.map((r) => [r.entity_id, r.temperature]))
  for (const room of c.rooms) {
    const t = temps.get(room.heat_entity ?? '') ?? temps.get(room.cool_entity ?? '')
    if (t === undefined) continue
    const { error } = await admin.from('climate_rooms').update({ current_temp: t, reading_at: now }).eq('room_id', room.room_id)
    if (error) return Response.json({ error: 'Could not save' }, { status: 500 })
  }
  return Response.json({ ok: true })
}
