'use client'

import type { RoomStatusInfo } from '@/lib/room-status'
import RoomRow from './RoomRow'
import { useCalendarDrag } from './useCalendarDrag'
import {
  DAY_WIDTH_PX,
  ROW_LABEL_WIDTH_PX,
  STICKY_LABEL_STYLE,
  isWeekend,
  type CalendarBooking,
  type CalendarRoom,
} from './geometry'

export type { CalendarBooking, CalendarRoom }

/**
 * Rolling-window room × day calendar for /house. Bars are bed-level
 * bookings; admins can drag them to another room/dates and tap to open
 * the booking panel.
 */
export default function BookingsCalendar({
  days,
  today,
  rooms,
  bookingsByRoom,
  startISO,
  canEdit,
  onBookingTap,
  roomStatuses,
}: {
  days: string[]
  /** Highlighted in the header (YYYY-MM-DD). */
  today: string
  rooms: CalendarRoom[]
  bookingsByRoom: Record<string, CalendarBooking[]>
  startISO: string
  /** Admins: enables drag-to-move. */
  canEdit: boolean
  /** Short tap on a bar (opens the slide-over on /house). */
  onBookingTap?: (bookingId: string) => void
  /** Optional status light per room id. */
  roomStatuses?: Record<string, RoomStatusInfo>
}) {
  const { drag, handlers, previewFor, moveError } = useCalendarDrag(startISO, canEdit)

  return (
    <>
      {moveError && <div className="fg-msg-error mb-3">{moveError}</div>}

      <div className="fg-card overflow-x-auto" style={{ padding: 0 }}>
        <div
          className="relative"
          style={{ minWidth: `${ROW_LABEL_WIDTH_PX + days.length * DAY_WIDTH_PX}px` }}
        >
          <div className="flex border-b" style={{ borderColor: 'var(--color-warm)' }}>
            <div
              className="shrink-0 px-4 py-3 fg-section-label flex items-center"
              style={STICKY_LABEL_STYLE}
            >
              Date →
            </div>
            <div className="flex flex-1">
              {days.map((iso, idx) => (
                <DayHeader
                  key={iso}
                  iso={iso}
                  isToday={iso === today}
                  showMonth={idx === 0 || iso.endsWith('-01')}
                />
              ))}
            </div>
          </div>

          {rooms.map((room) => (
            <RoomRow
              key={room.id}
              room={room}
              statusInfo={roomStatuses?.[room.id]}
              days={days}
              bookings={bookingsByRoom[room.id] ?? []}
              startISO={startISO}
              draggingBookingId={drag?.bookingId ?? null}
              dragPreview={previewFor(room.id)}
              handlers={handlers}
              onBookingTap={onBookingTap}
            />
          ))}
        </div>
      </div>

      {/* Floating ghost only when NOT over a drop cell — over a cell the
          dashed in-row preview shows where it will land. */}
      {drag && drag.snappedX === null && (
        <div className="fg-booking-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden>
          {drag.name}
        </div>
      )}
    </>
  )
}

function DayHeader({ iso, isToday, showMonth }: { iso: string; isToday: boolean; showMonth: boolean }) {
  const date = new Date(iso + 'T00:00:00')
  return (
    <div
      className="shrink-0 text-center py-2 border-r relative"
      style={{
        width: DAY_WIDTH_PX,
        borderColor: 'var(--color-warm)',
        background: isWeekend(iso) ? 'var(--color-cream)' : 'transparent',
      }}
    >
      {showMonth && (
        <div
          className="absolute top-0 left-1 text-[10px] fg-mono uppercase"
          style={{ color: 'var(--color-gold)' }}
        >
          {date.toLocaleDateString('en-GB', { month: 'short' })}
        </div>
      )}
      <div className="text-[10px] fg-mono" style={{ color: 'var(--color-muted)' }}>
        {date.toLocaleDateString('en-GB', { weekday: 'short' })[0]}
      </div>
      <div
        className="text-sm"
        style={{
          color: isToday ? 'var(--color-gold)' : 'var(--color-ink)',
          fontWeight: isToday ? 700 : 400,
        }}
      >
        {date.getDate()}
      </div>
    </div>
  )
}
