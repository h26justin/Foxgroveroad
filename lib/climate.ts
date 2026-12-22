// Decides what Home Assistant should do with each room, from bookings.
// Pure (tested in climate.test.ts); the API route does the I/O.
//
// Rules
//  - Heating comes on the day before check-in; cooling on the morning of
//    check-in. Each only in its configured months. A thermostat set to 20°
//    only heats if the room is colder, so "only if it's cold" comes free.
//  - Each instruction is sent until acknowledged, then never again, so a guest
//    who changes the temperature is not overridden.
//  - A room is not touched while an earlier guest is still in it.
//  - After check-out (or a cancellation), only things WE turned on are reset.

export type ClimateSettings = {
  enabled: boolean
  heat_start: string
  cool_start: string
  heat_months: number[]
  cool_months: number[]
}
export type ClimateRoom = {
  room_id: string
  enabled: boolean
  heat_entity: string | null
  heat_temp: number
  setback_temp: number
  cool_entity: string | null
  cool_temp: number
}
export type Stay = { room_id: string; check_in: string; check_out: string }
export type ClimateAction = 'heat' | 'cool' | 'reset_heat' | 'reset_cool'
export type LogRow = { command_id: string; room_id: string; stay_key: string; action: ClimateAction; entity_id: string }
export type ClimateCommand = {
  id: string
  room_id: string
  stay_key: string
  action: ClimateAction
  entity_id: string
  hvac_mode: 'heat' | 'cool' | 'off'
  temperature: number | null
}

/** Current London wall-clock time as 'YYYY-MM-DDTHH:MM' (sorts as a string). */
export function londonNow(d = new Date()): string {
  return d.toLocaleString('sv-SE', { timeZone: 'Europe/London' }).slice(0, 16).replace(' ', 'T')
}

function dayBefore(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

const monthOf = (iso: string) => Number(iso.slice(5, 7))
const later = (a: string, b: string) => (a > b ? a : b)

export type PlannedAction = { room_id: string; stay_key: string; action: 'heat' | 'cool'; entity_id: string; from: string; until: string; temperature: number }

/** Every pre-arrival heat/cool window for the given stays, ignoring the log. */
export function planStays(settings: ClimateSettings, rooms: ClimateRoom[], stays: Stay[], checkOutTime: string): PlannedAction[] {
  const out: PlannedAction[] = []
  for (const room of rooms) {
    if (!room.enabled) continue
    const mine = stays.filter((s) => s.room_id === room.room_id)
    const checkIns = [...new Set(mine.map((s) => s.check_in))].sort()
    for (const checkIn of checkIns) {
      const key = `${room.room_id}:${checkIn}`
      // Someone who arrived earlier may still be in the room.
      const freeFrom = mine
        .filter((s) => s.check_in < checkIn)
        .reduce((max, s) => later(max, `${s.check_out}T${checkOutTime}`), '')
      const until = `${checkIn}T23:59` // after arrival day the guest is in charge
      const add = (action: 'heat' | 'cool', entity: string | null, start: string, temperature: number) => {
        const from = later(start, freeFrom)
        if (entity && from <= until) out.push({ room_id: room.room_id, stay_key: key, action, entity_id: entity, from, until, temperature })
      }
      if (settings.heat_months.includes(monthOf(checkIn)))
        add('heat', room.heat_entity, `${dayBefore(checkIn)}T${settings.heat_start.slice(0, 5)}`, Number(room.heat_temp))
      if (settings.cool_months.includes(monthOf(checkIn)))
        add('cool', room.cool_entity, `${checkIn}T${settings.cool_start.slice(0, 5)}`, Number(room.cool_temp))
    }
  }
  return out
}

export function dueCommands(input: {
  settings: ClimateSettings
  rooms: ClimateRoom[]
  /** Approved stays, including ones that ended recently. */
  stays: Stay[]
  log: LogRow[]
  now: string
  checkOutTime: string
}): ClimateCommand[] {
  const { settings, rooms, stays, log, now, checkOutTime } = input
  if (!settings.enabled) return []
  const done = new Set(log.map((l) => l.command_id))
  const planned = planStays(settings, rooms, stays, checkOutTime)
  const out: ClimateCommand[] = []

  for (const p of planned) {
    const id = `${p.stay_key}:${p.action}`
    if (now < p.from || now > p.until || done.has(id)) continue
    out.push({ id, room_id: p.room_id, stay_key: p.stay_key, action: p.action, entity_id: p.entity_id, hvac_mode: p.action, temperature: p.temperature })
  }

  for (const l of log) {
    if (l.action !== 'heat' && l.action !== 'cool') continue
    const action = l.action === 'heat' ? 'reset_heat' : 'reset_cool'
    const id = `${l.stay_key}:${action}`
    if (done.has(id)) continue
    const checkIn = l.stay_key.slice(-10)
    // Still wanted: anyone in the room, this stay yet to finish, or the next
    // guest's own warm-up has already started.
    const mine = stays.filter((s) => s.room_id === l.room_id)
    const occupied = mine.some(
      (s) => (s.check_in === checkIn || s.check_in <= now.slice(0, 10)) && now < `${s.check_out}T${checkOutTime}`,
    )
    const nextStarted = planned.some(
      (p) => p.room_id === l.room_id && p.stay_key !== l.stay_key && p.action === l.action && now >= p.from && now <= p.until,
    )
    if (occupied || nextStarted) continue
    const room = rooms.find((r) => r.room_id === l.room_id)
    out.push({
      id,
      room_id: l.room_id,
      stay_key: l.stay_key,
      action,
      entity_id: l.entity_id,
      hvac_mode: l.action === 'heat' ? 'heat' : 'off',
      temperature: l.action === 'heat' ? Number(room?.setback_temp ?? 16) : null,
    })
  }
  return out
}
