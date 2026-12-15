'use client'

import { useCallback, useEffect, useMemo } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import type { RoomStatusInfo } from '@/lib/room-status'
import BookingsCalendar, { type CalendarBooking } from './calendar/BookingsCalendar'
import { RequestStrip, StatusStrip } from './HouseStrips'
import type {
  BookingGuest,
  ChildRow,
  LinkableProfile,
  PanelBooking,
  PanelProfile,
  PanelRequest,
  PanelRoom,
  PickerGuest,
  PrearrivalCheck,
  PrearrivalTemplate,
  RequesterNotes,
} from './panel/types'

// Only needed once a booking is opened — keep it out of the initial bundle.
const BookingPanel = dynamic(() => import('./panel/BookingPanel'))

const NAV_BTN = { width: 'auto', padding: '6px 12px' } as const
const CTA_BTN = { width: 'auto', padding: '8px 14px' } as const

export type HouseStatusCounts = {
  stayingTonight: number
  arrivingTomorrow: number
  pendingCount: number
  needsBedsCount: number
  cotsNeededThisMonth: number
}

export default function HouseClient({
  profile,
  isAdmin,
  today,
  monthLabel,
  startISO,
  days,
  prevStart,
  nextStart,
  thisMonthStart,
  rooms,
  visibleBookings,
  visibleRequests,
  allChildren,
  templates,
  checks,
  requesterGuestNotesById,
  guestsByRequest,
  allGuestsForPicker,
  linkableProfilesForPicker,
  statusCounts,
  selectedBookingId,
  selectedRequestId,
  savedMessage,
  errorMessage,
  roomStatuses,
}: {
  profile: PanelProfile
  isAdmin: boolean
  today: string
  monthLabel: string
  startISO: string
  days: string[]
  prevStart: string
  nextStart: string
  thisMonthStart: string
  rooms: PanelRoom[]
  visibleBookings: PanelBooking[]
  visibleRequests: PanelRequest[]
  allChildren: ChildRow[]
  templates: PrearrivalTemplate[]
  checks: PrearrivalCheck[]
  requesterGuestNotesById: Record<string, RequesterNotes>
  guestsByRequest: Record<string, BookingGuest[]>
  allGuestsForPicker: PickerGuest[]
  linkableProfilesForPicker: LinkableProfile[]
  statusCounts: HouseStatusCounts
  selectedBookingId: string | null
  selectedRequestId: string | null
  savedMessage: string | null
  errorMessage: string | null
  roomStatuses: Record<string, RoomStatusInfo>
}) {
  const router = useRouter()
  const searchParams = useSearchParams()

  // The panel is driven by URL params so a refresh keeps it open.
  const openPanel = useCallback(
    (params: { booking?: string | null; request?: string | null }) => {
      const sp = new URLSearchParams(searchParams?.toString() ?? '')
      for (const key of ['booking', 'request'] as const) {
        const v = params[key]
        if (v != null) sp.set(key, v)
        else sp.delete(key)
      }
      router.push(`/house?${sp.toString()}`, { scroll: false })
    },
    [router, searchParams],
  )
  const closePanel = useCallback(() => openPanel({ booking: null, request: null }), [openPanel])
  const openRequest = (requestId: string) => openPanel({ booking: null, request: requestId })

  const pendingVisible = useMemo(
    () => visibleRequests.filter((r) => r.status === 'pending'),
    [visibleRequests],
  )
  const approvedUnassigned = useMemo(() => {
    const withBeds = new Set(visibleBookings.map((b) => b.request_id).filter(Boolean))
    return visibleRequests.filter((r) => r.status === 'approved' && !withBeds.has(r.id))
  }, [visibleRequests, visibleBookings])

  // Non-admins see the calendar anonymised: no guest names.
  const bookingsByRoom = useMemo(() => {
    const m: Record<string, CalendarBooking[]> = {}
    for (const b of visibleBookings) {
      const roomId = b.beds?.room_id
      if (!roomId) continue
      const shown: CalendarBooking = isAdmin
        ? b
        : { ...b, guest_name: 'Booked', profiles: b.profiles ? { full_name: 'Booked' } : null }
      ;(m[roomId] ??= []).push(shown)
    }
    return m
  }, [visibleBookings, isAdmin])

  const selectedBooking = selectedBookingId
    ? visibleBookings.find((b) => b.id === selectedBookingId) ?? null
    : null
  const selectedRequestKey = selectedRequestId ?? selectedBooking?.request_id ?? null
  const selectedRequest = selectedRequestKey
    ? visibleRequests.find((r) => r.id === selectedRequestKey) ?? null
    : null
  const isPanelOpen = !!(selectedBookingId || selectedRequestId)

  // Lock body scroll while the panel is open (mobile especially).
  useEffect(() => {
    if (!isPanelOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [isPanelOpen])

  return (
    <div>
      <div className="mb-6 flex items-baseline justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl mb-1" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-ink)' }}>
            House
          </h1>
          <p className="text-sm fg-mono" style={{ color: 'var(--color-muted)' }}>
            {monthLabel}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin ? (
            <Link href="/house/new-booking" className="fg-btn-gold text-xs" style={CTA_BTN}>
              + New booking
            </Link>
          ) : (
            <Link href="/bookings/new" className="fg-btn-gold text-xs" style={CTA_BTN}>
              + Request a stay
            </Link>
          )}
        </div>
      </div>

      {savedMessage && <div className="fg-msg-success mb-4">{savedMessage}</div>}
      {errorMessage && <div className="fg-msg-error mb-4">{errorMessage}</div>}

      {isAdmin && (
        <>
          <StatusStrip {...statusCounts} />
          {pendingVisible.length > 0 && (
            <RequestStrip
              title="Pending review"
              tone="amber"
              actionLabel="Review →"
              requests={pendingVisible}
              onTap={openRequest}
            />
          )}
          {approvedUnassigned.length > 0 && (
            <RequestStrip
              title="Needs bed setup"
              tone="red"
              actionLabel="Assign →"
              requests={approvedUnassigned}
              onTap={openRequest}
            />
          )}
        </>
      )}

      {/* Rolling 31-day window: prev/next shift by a window, Today snaps back. */}
      <div className="flex gap-2 mb-4 flex-wrap">
        <Link href={`/house?start=${prevStart}`} className="fg-btn-ghost text-xs" style={NAV_BTN}>
          ← Earlier
        </Link>
        {startISO !== thisMonthStart && (
          <Link href={`/house?start=${thisMonthStart}`} className="fg-btn-ghost text-xs" style={NAV_BTN}>
            Today
          </Link>
        )}
        <Link href={`/house?start=${nextStart}`} className="fg-btn-ghost text-xs" style={NAV_BTN}>
          Later →
        </Link>
      </div>

      <BookingsCalendar
        days={days}
        today={today}
        rooms={rooms}
        bookingsByRoom={bookingsByRoom}
        startISO={startISO}
        canEdit={isAdmin}
        onBookingTap={isAdmin ? (id) => openPanel({ booking: id, request: null }) : undefined}
        roomStatuses={roomStatuses}
      />

      {isPanelOpen && (
        <>
          <div className="fg-panel-backdrop" onClick={closePanel} aria-hidden />
          <BookingPanel
            profile={profile}
            booking={selectedBooking}
            request={selectedRequest}
            rooms={rooms}
            allBookingsForRequest={visibleBookings.filter(
              (b) => b.request_id && b.request_id === selectedRequest?.id,
            )}
            allOverlappingBookings={visibleBookings.filter(
              (b) =>
                selectedRequest &&
                b.request_id !== selectedRequest.id &&
                b.check_in < selectedRequest.check_out &&
                b.check_out > selectedRequest.check_in,
            )}
            childrenForRequest={
              selectedRequest ? allChildren.filter((c) => c.request_id === selectedRequest.id) : []
            }
            templates={templates}
            checksForRequest={
              selectedRequest ? checks.filter((c) => c.booking_request_id === selectedRequest.id) : []
            }
            requesterNotes={selectedRequest ? requesterGuestNotesById[selectedRequest.requested_by] ?? null : null}
            bookingGuests={selectedRequest ? guestsByRequest[selectedRequest.id] ?? [] : []}
            allGuestsForPicker={allGuestsForPicker}
            linkableProfilesForPicker={linkableProfilesForPicker}
            onClose={closePanel}
          />
        </>
      )}
    </div>
  )
}
