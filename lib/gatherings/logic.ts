import type {
  GatheringGuest,
  GatheringItem,
  ItemTableware,
  Recipe,
  Tableware,
  TimelineStep,
} from '../types/gatherings'

// Pure planning rules, no I/O (unit-tested in logic.test.ts).
// Dates are 'YYYY-MM-DD', times 'HH:MM' or Postgres 'HH:MM:SS'.

/** Landing → home: 45 min through the airport + 1h30 drive. */
export const LANDING_TO_HOME_MIN = 45 + 90
/** Leave home → take-off: 1h30 drive + 2h at the airport. */
export const LEAVE_TO_TAKEOFF_MIN = 90 + 120

export function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function daysInclusive(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to && out.length < 120; d = addDays(d, 1)) out.push(d)
  return out
}

/** Shift a local date + time by minutes, rolling the date over midnight. */
export function shift(day: string, time: string, minutes: number): { day: string; time: string } {
  const [h, m] = time.split(':').map(Number)
  const total = h * 60 + m + minutes
  const dayShift = Math.floor(total / 1440)
  const t = total - dayShift * 1440
  return {
    day: addDays(day, dayShift),
    time: `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`,
  }
}

/** '18:30:00' → '6:30pm', '10:00' → '10am' */
export function fmtTime(t: string | null | undefined): string {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`
}

type Travel = Pick<
  GatheringGuest,
  'arrives_on' | 'arrives_time' | 'arrives_by_flight' | 'leaves_on' | 'leaves_time' | 'leaves_by_flight'
>

/** When they walk through the door. */
export function atHouse(g: Travel): { day: string; time: string | null } | null {
  if (!g.arrives_on) return null
  if (!g.arrives_time) return { day: g.arrives_on, time: null }
  return shift(g.arrives_on, g.arrives_time, g.arrives_by_flight ? LANDING_TO_HOME_MIN : 0)
}

/** When they need to walk out of the door. */
export function leaveHouse(g: Travel): { day: string; time: string | null } | null {
  if (!g.leaves_on) return null
  if (!g.leaves_time) return { day: g.leaves_on, time: null }
  return shift(g.leaves_on, g.leaves_time, g.leaves_by_flight ? -LEAVE_TO_TAKEOFF_MIN : 0)
}

/** Is this guest around at `day` (and `time`, when both are known)? */
export function isAround(g: GatheringGuest, day: string, time?: string | null): boolean {
  if (g.rsvp === 'no') return false
  const a = atHouse(g)
  const l = leaveHouse(g)
  // A day guest with only an arrival date is here for that day only.
  if (a && g.staying === 'day' && !l && a.day !== day) return false
  const t = time?.slice(0, 5)
  if (a && (day < a.day || (day === a.day && t && a.time && t < a.time))) return false
  if (l && (day > l.day || (day === l.day && t && l.time && t > l.time))) return false
  return true
}

export function attendees(item: GatheringItem, guests: GatheringGuest[]): GatheringGuest[] {
  if (item.attendee_ids) {
    const ids = new Set(item.attendee_ids)
    return guests.filter((g) => ids.has(g.id) && g.rsvp !== 'no')
  }
  return guests.filter((g) => isAround(g, item.day, item.at_time))
}

export type MealCount = { covers: number; unconfirmed: number; diets: { name: string; diet: string }[] }

/** How many to cook and lay for. Unconfirmed guests are counted, and flagged. */
export function mealCount(item: GatheringItem, guests: GatheringGuest[]): MealCount {
  const at = attendees(item, guests)
  return {
    covers: item.covers ?? item.hosts_eating + at.length,
    unconfirmed: at.filter((g) => g.rsvp !== 'yes').length,
    diets: at.filter((g) => g.diet?.trim()).map((g) => ({ name: g.name, diet: g.diet!.trim() })),
  }
}

export type SettingLine = { id: string; name: string; needed: number; owned: number; short: number; location: string | null }

export function tableSetting(covers: number, rows: ItemTableware[], tableware: Tableware[]): SettingLine[] {
  const byId = new Map(tableware.map((t) => [t.id, t]))
  return rows.flatMap((r) => {
    const t = byId.get(r.tableware_id)
    if (!t) return []
    const needed = Math.ceil(covers * Number(r.per_person)) + r.extra
    return [{ id: t.id, name: t.name, needed, owned: t.quantity, short: Math.max(0, needed - t.quantity), location: t.location }]
  })
}

/** "90 | Potatoes in the oven" per line → steps, longest lead first. */
export function parseTimeline(text: string): { steps: TimelineStep[]; bad: string[] } {
  const steps: TimelineStep[] = []
  const bad: string[] = []
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const m = /^(\d{1,4})\s*[|:,-]\s*(.+)$/.exec(line)
    if (m) steps.push({ before: Number(m[1]), text: m[2].trim() })
    else bad.push(line)
  }
  return { steps: steps.sort((a, b) => b.before - a.before), bad }
}

export type CookStep = { day: string; time: string; text: string; recipe: string }

/** Merge every recipe's timeline into one, worked back from serving time. */
export function cookingTimeline(day: string, serveAt: string, recipes: Recipe[]): CookStep[] {
  return recipes
    .flatMap((r) => (r.timeline ?? []).map((s) => ({ ...shift(day, serveAt, -s.before), text: s.text, recipe: r.title })))
    .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time))
}

export type PlanEntry = { time: string | null; text: string; detail: string | null }

/**
 * What one party of guests may see: their own travel, plus guest-visible
 * items on days they are around. Never includes other guests' names or
 * diets, lists, table notes or hidden items.
 */
export function guestPlan(
  items: GatheringItem[],
  party: GatheringGuest[],
  range: { from: string; to: string },
): { day: string; entries: PlanEntry[] }[] {
  const byDay = new Map<string, PlanEntry[]>()
  const add = (day: string, e: PlanEntry) => byDay.set(day, [...(byDay.get(day) ?? []), e])
  const coming = party.filter((g) => g.rsvp !== 'no')

  for (const it of items) {
    if (!it.guest_visible || it.day < range.from || it.day > range.to) continue
    if (attendees(it, coming).length === 0) continue
    add(it.day, { time: it.at_time, text: it.title, detail: it.details })
  }
  for (const g of coming) {
    const a = atHouse(g)
    if (a?.time) add(a.day, { time: a.time, text: `${g.name} arrives`, detail: g.arrives_detail })
    const l = leaveHouse(g)
    if (l?.time) add(l.day, { time: l.time, text: `${g.name} leaves for ${g.leaves_by_flight ? 'the airport' : 'home'}`, detail: g.leaves_detail })
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, entries]) => ({ day, entries: entries.sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '')) }))
}
