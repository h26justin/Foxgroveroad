'use client'

import { useRef, type PointerEvent } from 'react'
import { diffDaysISO } from '@/lib/dates'
import {
  DAY_WIDTH_PX,
  formatShortRange,
  visibleSpan,
  type CalendarBooking,
  BAR_INSET_PX,
} from './geometry'

/** Pointer handlers the calendar passes down to every bar. */
export type BarPointerHandlers = {
  onPointerDown: (e: PointerEvent, booking: CalendarBooking, x: number) => void
  onPointerMove: (e: PointerEvent) => void
  onPointerUp: (e: PointerEvent) => void
  onPointerCancel: (e: PointerEvent) => void
}

/** One stay on the calendar. Short tap → onBookingTap; drag → move. */
export default function BookingBar({
  booking,
  roomName,
  startISO,
  totalDays,
  isBeingDragged,
  lane,
  laneCount,
  handlers,
  onBookingTap,
}: {
  booking: CalendarBooking
  roomName: string
  startISO: string
  totalDays: number
  isBeingDragged: boolean
  lane: number
  laneCount: number
  handlers: BarPointerHandlers
  onBookingTap?: (bookingId: string) => void
}) {
  // Hooks before the early return (Rules of Hooks): a bar scrolling out of
  // view must not change the hook count.
  const startRef = useRef<{ x: number; y: number; t: number } | null>(null)
  const movedRef = useRef(false)
  const span = visibleSpan(startISO, booking.check_in, booking.check_out, totalDays)
  if (!span) return null

  const leftPx = span.start * DAY_WIDTH_PX
  const widthPx = (span.end - span.start) * DAY_WIDTH_PX
  const name = booking.guest_name ?? booking.profiles?.full_name ?? 'Guest'
  const nights = diffDaysISO(booking.check_in, booking.check_out)

  // One lane: 40px bar at top 8. Several lanes: compact 30px bars (close to
  // the 44px tap-target ideal; the row grows to fit).
  const isCompact = laneCount > 1
  const barTop = isCompact ? 4 + lane * (30 + 3) : 8
  const barHeight = isCompact ? 30 : 40

  return (
    <div
      className="fg-booking-bar"
      style={{
        left: leftPx + BAR_INSET_PX,
        width: widthPx - 4,
        top: barTop,
        height: barHeight,
        fontSize: isCompact ? 10 : 11,
        opacity: isBeingDragged ? 0.35 : 1,
      }}
      onPointerDown={(e) => {
        startRef.current = { x: e.clientX, y: e.clientY, t: Date.now() }
        movedRef.current = false
        handlers.onPointerDown(e, booking, e.clientX)
      }}
      onPointerMove={(e) => {
        const start = startRef.current
        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) {
          movedRef.current = true
        }
        handlers.onPointerMove(e)
      }}
      onPointerUp={(e) => {
        const start = startRef.current
        const wasShortTap = start && !movedRef.current && Date.now() - start.t < 300
        startRef.current = null
        handlers.onPointerUp(e)
        if (wasShortTap) onBookingTap?.(booking.id)
      }}
      onPointerCancel={(e) => {
        startRef.current = null
        movedRef.current = false
        handlers.onPointerCancel(e)
      }}
    >
      <span className="truncate">{name}</span>
      <div className="fg-booking-bar-pop" aria-hidden="true">
        <div className="fg-booking-bar-pop-name">{name}</div>
        <div className="fg-booking-bar-pop-meta">
          {roomName} · {formatShortRange(booking.check_in, booking.check_out)} · {nights} night
          {nights === 1 ? '' : 's'}
        </div>
      </div>
    </div>
  )
}
