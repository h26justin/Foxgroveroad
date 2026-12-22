import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isMissingSchemaError } from '@/lib/types/new-tables'
import { dueCommands, londonNow, planStays, type ClimateRoom, type ClimateSettings, type LogRow, type Stay } from './climate'

export type ClimateRoomRow = ClimateRoom & { current_temp: number | null; reading_at: string | null }
export type ClimateLogRow = LogRow & { temperature: number | null; done_at: string }

/** House info holds free text such as "11am" or "10:30". */
export function parseClock(s: string | null | undefined, fallback: string): string {
  const m = /^\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/i.exec(s ?? '')
  if (!m) return fallback
  let h = Number(m[1])
  const min = Number(m[2] ?? 0)
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0)
  if (h > 23 || min > 59) return fallback
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

/** Everything needed to decide and display room climate. Pass an admin or service client. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function loadClimate(db: SupabaseClient<any, any, any>) {
  const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
  const [settings, rooms, log, stays, checkout, flag] = await Promise.all([
    db.from('climate_settings').select('enabled, heat_start, cool_start, heat_months, cool_months, last_seen_at').eq('id', 'singleton').maybeSingle(),
    db.from('climate_rooms').select('room_id, enabled, heat_entity, heat_temp, setback_temp, cool_entity, cool_temp, current_temp, reading_at'),
    db.from('climate_log').select('command_id, room_id, stay_key, action, entity_id, temperature, done_at').gte('done_at', new Date(Date.now() - 90 * 864e5).toISOString()).order('done_at', { ascending: false }),
    db
      .from('bookings')
      .select('check_in, check_out, beds:beds!bookings_bed_id_fkey!inner(room_id)')
      .eq('status', 'approved')
      .gte('check_out', day(-90))
      .lte('check_in', day(60)),
    db.from('house_settings').select('value').eq('key', 'check_out_time').maybeSingle(),
    db.from('feature_flags').select('enabled').eq('name', 'climate').maybeSingle(),
  ])
  // A failed read must never look like "no bookings", which would reset rooms.
  for (const r of [settings, rooms, log, stays, checkout, flag]) {
    if (r.error) return { ok: false as const, missing: isMissingSchemaError(r.error), error: r.error.message }
  }
  if (!settings.data) return { ok: false as const, missing: true, error: 'climate_settings has no row' }
  const s = settings.data as ClimateSettings & { last_seen_at: string | null }
  const active = s.enabled && flag.data?.enabled !== false
  const roomRows = (rooms.data ?? []) as ClimateRoomRow[]
  const logRows = (log.data ?? []) as ClimateLogRow[]
  const stayRows: Stay[] = ((stays.data ?? []) as unknown as { check_in: string; check_out: string; beds: { room_id: string } }[]).map((b) => ({
    room_id: b.beds.room_id,
    check_in: b.check_in,
    check_out: b.check_out,
  }))
  const now = londonNow()
  const checkOutTime = parseClock(checkout.data?.value, '11:00')
  return {
    ok: true as const,
    settings: s,
    active,
    rooms: roomRows,
    log: logRows,
    now,
    planned: planStays(s, roomRows, stayRows, checkOutTime).filter((p) => p.until >= now),
    commands: dueCommands({ settings: { ...s, enabled: active }, rooms: roomRows, stays: stayRows, log: logRows, now, checkOutTime }),
  }
}
