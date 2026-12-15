'use client'

import { useEffect, useState, useTransition, type PointerEvent } from 'react'
import { useRouter } from 'next/navigation'
import { addDaysISO, diffDaysISO } from '@/lib/dates'
import { moveBookingToRoomAndDates } from '../actions'
import type { BarPointerHandlers } from './BookingBar'
import type { DragPreview } from './RoomRow'
import { BAR_INSET_PX, DAY_WIDTH_PX, type CalendarBooking } from './geometry'

type Cell = { roomId: string; date: string }

type DragState = {
  bookingId: string
  name: string
  originalCheckIn: string
  originalCheckOut: string
  originalRoomId: string
  /** Day column (from startISO) the user grabbed the bar at. */
  grabDateOffset: number
  durationDays: number
  /** Pointer position — the ghost follows it when not over a cell. */
  x: number
  y: number
  /** Snapped position when over a valid drop cell (ghost hidden then). */
  snappedX: number | null
  snappedY: number | null
}

/** The day cell under a point. While dragging the bar sits on top of the
 *  cells, so look through the whole element stack. */
function cellAt(x: number, y: number): Cell | null {
  for (const el of document.elementsFromPoint(x, y)) {
    if (el instanceof HTMLElement && el.dataset.cell && el.dataset.roomId && el.dataset.date) {
      return { roomId: el.dataset.roomId, date: el.dataset.date }
    }
  }
  return null
}

/**
 * Pointer-driven drag-and-drop for calendar bars: drag a stay to another
 * room and/or dates; on release it calls moveBookingToRoomAndDates and
 * refreshes. Errors are surfaced via `moveError` (auto-clears after 5s).
 */
export function useCalendarDrag(startISO: string, enabled: boolean) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [drag, setDrag] = useState<DragState | null>(null)
  const [hoverCell, setHoverCell] = useState<Cell | null>(null)
  const [moveError, setMoveError] = useState<string | null>(null)

  // Days into the booking where the user grabbed it.
  const grabWithinBooking = (d: DragState) =>
    d.grabDateOffset - diffDaysISO(startISO, d.originalCheckIn)

  const onPointerDown = (e: PointerEvent, booking: CalendarBooking, grabClientX: number) => {
    if (!enabled) return
    if (e.button !== 0 && e.pointerType === 'mouse') return
    if (!booking.beds) return
    const target = e.currentTarget as HTMLElement
    target.setPointerCapture(e.pointerId)

    // The bar's left edge is check-in or the window start, whichever is later.
    const visibleStart = Math.max(0, diffDaysISO(startISO, booking.check_in))
    // The bar is drawn BAR_INSET_PX right of its first cell; add it back so
    // the grabbed day matches the grid cell under the pointer.
    const cellsIntoBar = Math.floor(
      (grabClientX - target.getBoundingClientRect().left + BAR_INSET_PX) / DAY_WIDTH_PX,
    )
    setDrag({
      bookingId: booking.id,
      name: booking.guest_name ?? booking.profiles?.full_name ?? 'Guest',
      originalCheckIn: booking.check_in,
      originalCheckOut: booking.check_out,
      originalRoomId: booking.beds.room_id,
      grabDateOffset: visibleStart + cellsIntoBar,
      durationDays: diffDaysISO(booking.check_in, booking.check_out),
      x: e.clientX,
      y: e.clientY,
      snappedX: null,
      snappedY: null,
    })
  }

  const onPointerMove = (e: PointerEvent) => {
    if (!drag) return
    e.preventDefault()
    const cell = cellAt(e.clientX, e.clientY)
    setHoverCell(cell)

    let snappedX: number | null = null
    let snappedY: number | null = null
    if (cell) {
      const rowEl = document.querySelector<HTMLElement>(
        `[data-room-row-id="${CSS.escape(cell.roomId)}"]`,
      )
      if (rowEl) {
        const previewStart = diffDaysISO(startISO, cell.date) - grabWithinBooking(drag)
        const rect = rowEl.getBoundingClientRect()
        // Match BookingBar's "left + 2" inset; centre vertically in the row
        // (rows grow with stacked lanes).
        snappedX = rect.left + previewStart * DAY_WIDTH_PX + 2
        snappedY = rect.top + (rect.height - 40) / 2
      }
    }
    setDrag((prev) => (prev ? { ...prev, x: e.clientX, y: e.clientY, snappedX, snappedY } : prev))
  }

  const onPointerUp = (e: PointerEvent) => {
    if (!drag) return
    try {
      ;(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId)
    } catch {
      /* already released */
    }
    // v44: recompute from the release point instead of trusting the
    // hoverCell state, which can lag one move behind under batching.
    const dropCell = cellAt(e.clientX, e.clientY) ?? hoverCell
    const d = drag
    setDrag(null)
    setHoverCell(null)
    if (!dropCell) return

    const deltaDays = diffDaysISO(addDaysISO(startISO, d.grabDateOffset), dropCell.date)
    const newCheckIn = addDaysISO(d.originalCheckIn, deltaDays)
    const newCheckOut = addDaysISO(d.originalCheckOut, deltaDays)
    if (
      newCheckIn === d.originalCheckIn &&
      newCheckOut === d.originalCheckOut &&
      dropCell.roomId === d.originalRoomId
    ) {
      return
    }

    startTransition(async () => {
      const result = await moveBookingToRoomAndDates(d.bookingId, dropCell.roomId, newCheckIn, newCheckOut)
      if (result?.error) {
        setMoveError(result.error)
        return
      }
      setMoveError(null)
      router.refresh()
    })
  }

  const onPointerCancel = (e: PointerEvent) => {
    if (!drag) return
    try {
      ;(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId)
    } catch {
      /* already released */
    }
    setDrag(null)
    setHoverCell(null)
  }

  // Lock body scroll while dragging.
  useEffect(() => {
    if (!drag) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [drag])

  useEffect(() => {
    if (!moveError) return
    const t = setTimeout(() => setMoveError(null), 5000)
    return () => clearTimeout(t)
  }, [moveError])

  const handlers: BarPointerHandlers = { onPointerDown, onPointerMove, onPointerUp, onPointerCancel }

  const previewFor = (roomId: string): DragPreview | null =>
    drag && hoverCell && hoverCell.roomId === roomId
      ? {
          previewStartDate: addDaysISO(hoverCell.date, -grabWithinBooking(drag)),
          durationDays: drag.durationDays,
        }
      : null

  return { drag, handlers, previewFor, moveError }
}
