'use client'

import { addDaysISO } from '@/lib/dates'
import { floorLabelShort } from '@/lib/floors'
import type { RoomStatusInfo } from '@/lib/room-status'
import RoomStatusLight from '../../RoomStatusLight'
import BookingBar, { type BarPointerHandlers } from './BookingBar'
import {
  DAY_WIDTH_PX,
  STICKY_LABEL_STYLE,
  assignLanes,
  isWeekend,
  rowMinHeight,
  visibleSpan,
  type CalendarBooking,
  type CalendarRoom,
} from './geometry'

export type DragPreview = {
  previewStartDate: string
  durationDays: number
}

/** One bedroom row: sticky label, day cells (drop targets) and its bars. */
export default function RoomRow({
  room,
  statusInfo,
  days,
  bookings,
  startISO,
  draggingBookingId,
  dragPreview,
  handlers,
  onBookingTap,
}: {
  room: CalendarRoom
  statusInfo?: RoomStatusInfo
  days: string[]
  bookings: CalendarBooking[]
  startISO: string
  draggingBookingId: string | null
  /** Set only on the row currently under the pointer while dragging. */
  dragPreview: DragPreview | null
  handlers: BarPointerHandlers
  onBookingTap?: (bookingId: string) => void
}) {
  const totalDays = days.length
  const { laneById, laneCount } = assignLanes(bookings)
  const minHeight = rowMinHeight(laneCount)

  return (
    <div className="flex border-b items-stretch" style={{ borderColor: 'var(--color-warm)' }}>
      <div className="shrink-0 px-4 py-3" style={STICKY_LABEL_STYLE}>
        <div
          className="text-sm flex items-center gap-2"
          style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-ink)' }}
        >
          <RoomStatusLight info={statusInfo} size={9} />
          <span>{room.name}</span>
        </div>
        <div className="text-[10px] fg-mono" style={{ color: 'var(--color-muted)' }}>
          {room.is_owner_room ? 'owner only' : floorLabelShort(room.floor)}
        </div>
      </div>
      <div
        className="relative flex-1"
        data-room-row-id={room.id}
        style={{ minHeight, width: totalDays * DAY_WIDTH_PX }}
      >
        {days.map((iso, i) => (
          <div
            key={iso}
            data-cell="1"
            data-room-id={room.id}
            data-date={iso}
            className="absolute top-0 bottom-0 border-r"
            style={{
              left: i * DAY_WIDTH_PX,
              width: DAY_WIDTH_PX,
              borderColor: 'var(--color-warm)',
              opacity: 0.5,
              background: isWeekend(iso) ? 'var(--color-cream)' : 'transparent',
            }}
          />
        ))}

        {dragPreview && (
          <DropPreview
            startISO={startISO}
            preview={dragPreview}
            totalDays={totalDays}
            rowMinHeight={minHeight}
          />
        )}

        {bookings.map((b) => (
          <BookingBar
            key={b.id}
            booking={b}
            roomName={room.name}
            startISO={startISO}
            totalDays={totalDays}
            isBeingDragged={draggingBookingId === b.id}
            lane={laneById.get(b.id) ?? 0}
            laneCount={laneCount}
            handlers={handlers}
            onBookingTap={onBookingTap}
          />
        ))}
      </div>
    </div>
  )
}

/** Dashed outline of where the dragged booking would land if released. */
function DropPreview({
  startISO,
  preview,
  totalDays,
  rowMinHeight,
}: {
  startISO: string
  preview: DragPreview
  totalDays: number
  rowMinHeight: number
}) {
  const end = addDaysISO(preview.previewStartDate, preview.durationDays)
  const span = visibleSpan(startISO, preview.previewStartDate, end, totalDays)
  if (!span) return null
  return (
    <div
      className="absolute rounded"
      style={{
        left: span.start * DAY_WIDTH_PX + 2,
        width: (span.end - span.start) * DAY_WIDTH_PX - 4,
        top: 4,
        height: rowMinHeight - 8,
        border: '2px dashed var(--color-gold)',
        background: 'var(--color-gold-tint)',
        pointerEvents: 'none',
      }}
    />
  )
}
