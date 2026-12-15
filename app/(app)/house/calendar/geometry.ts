import type { CSSProperties } from 'react'
import { diffDaysISO } from '@/lib/dates'

/** Pure layout helpers for the House booking calendar (unit-tested). */

export const DAY_WIDTH_PX = 36
/** Horizontal gap between a booking bar and the start of its first day cell. */
export const BAR_INSET_PX = 2
// v44 — narrow enough for phones, and sticky so the room name stays in
// view while scrolling dates horizontally.
export const ROW_LABEL_WIDTH_PX = 170
export const STICKY_LABEL_STYLE: CSSProperties = {
  width: ROW_LABEL_WIDTH_PX,
  position: 'sticky',
  left: 0,
  zIndex: 2,
  background: 'var(--color-paper, var(--color-surface))',
}

export type CalendarBooking = {
  id: string
  bed_id: string | null
  check_in: string
  check_out: string
  request_id: string | null
  guest_name: string | null
  guest_id?: string | null
  beds: { room_id: string } | null
  profiles: { full_name: string } | null
}

export type CalendarRoom = {
  id: string
  name: string
  floor: number
  is_owner_room: boolean
}

/** The visible slice of a stay, in day columns from the window start. */
export function visibleSpan(
  startISO: string,
  checkIn: string,
  checkOut: string,
  totalDays: number,
): { start: number; end: number } | null {
  const start = Math.max(0, diffDaysISO(startISO, checkIn))
  const end = Math.min(totalDays, diffDaysISO(startISO, checkOut))
  return end > start ? { start, end } : null
}

/**
 * Stack overlapping bookings into horizontal lanes. Two bookings share a
 * lane only when their ranges don't overlap (check-out day may equal the
 * next check-in). Returns lane index per booking id and the lane count
 * (at least 1).
 */
export function assignLanes(
  bookings: Pick<CalendarBooking, 'id' | 'check_in' | 'check_out'>[],
): { laneById: Map<string, number>; laneCount: number } {
  const sorted = [...bookings].sort(
    (a, b) =>
      a.check_in.localeCompare(b.check_in) || a.check_out.localeCompare(b.check_out),
  )
  const laneEnds: string[] = []
  const laneById = new Map<string, number>()
  for (const b of sorted) {
    let lane = laneEnds.findIndex((end) => end <= b.check_in)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(b.check_out)
    } else {
      laneEnds[lane] = b.check_out
    }
    laneById.set(b.id, lane)
  }
  return { laneById, laneCount: laneEnds.length || 1 }
}

/** Row height: 56px for one lane, else enough for compact stacked bars. */
export function rowMinHeight(laneCount: number): number {
  if (laneCount <= 1) return 56
  const BAR = 22
  const GAP = 2
  const INSET = 4
  return INSET + laneCount * BAR + (laneCount - 1) * GAP + INSET
}

/** "12 May → 14 May" (compact, for the bar popover). */
export function formatShortRange(a: string, b: string): string {
  const opt: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
  const fmt = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', opt)
  return `${fmt(a)} → ${fmt(b)}`
}

export function isWeekend(iso: string): boolean {
  const day = new Date(iso + 'T00:00:00Z').getUTCDay()
  return day === 0 || day === 6
}
