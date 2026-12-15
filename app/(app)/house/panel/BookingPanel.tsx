'use client'

import { useEffect } from 'react'
import BedAssignments from './BedAssignments'
import GuestListSection from './GuestListSection'
import { GroupSection, RequesterNotesSection } from './InfoSections'
import PanelHeader from './PanelHeader'
import PrearrivalChecklist from './PrearrivalChecklist'
import RequestActions from './RequestActions'
import {
  blockedBedOccupants,
  canonicalBedMap,
  checklistByRoom,
  cotSummary,
  groupBy,
  guestRoomsByFloor,
  panelHeadline,
} from './panel-model'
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
} from './types'

/**
 * Slide-over for one booking on /house. Admins get the full editor
 * (approve/decline, dates, guests, beds); cleaners see the pre-arrival
 * checklist.
 */
export default function BookingPanel({
  profile,
  booking,
  request,
  rooms,
  allBookingsForRequest,
  allOverlappingBookings,
  childrenForRequest,
  templates,
  checksForRequest,
  requesterNotes,
  bookingGuests,
  allGuestsForPicker,
  linkableProfilesForPicker,
  onClose,
}: {
  profile: PanelProfile
  booking: PanelBooking | null
  request: PanelRequest | null
  rooms: PanelRoom[]
  allBookingsForRequest: PanelBooking[]
  allOverlappingBookings: PanelBooking[]
  childrenForRequest: ChildRow[]
  templates: PrearrivalTemplate[]
  checksForRequest: PrearrivalCheck[]
  requesterNotes: RequesterNotes | null
  bookingGuests: BookingGuest[]
  allGuestsForPicker: PickerGuest[]
  linkableProfilesForPicker: LinkableProfile[]
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!request && !booking) {
    return (
      <aside className="fg-panel" role="dialog" aria-label="Booking">
        <PanelHeader title="Not found" subtitle="" status={null} onClose={onClose} />
        <div className="p-5">
          <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
            This booking is no longer in the visible window. Try navigating to the month it&apos;s in.
          </p>
        </div>
      </aside>
    )
  }

  const isAdmin = profile.role === 'admin'
  const isApproved = request?.status === 'approved'
  const { guestName, dates, nights, adultsLine } = panelHeadline(booking, request)

  const occupiedRoomIds = new Set<string>()
  for (const b of allBookingsForRequest) {
    if (b.beds?.room_id) occupiedRoomIds.add(b.beds.room_id)
  }
  const cots = cotSummary(childrenForRequest, rooms, occupiedRoomIds)
  const { templatesByRoom, checkedTemplateIds } = checklistByRoom(templates, checksForRequest, occupiedRoomIds)
  const bookingsByBed = groupBy(allBookingsForRequest, (b) => b.bed_id)
  const { roomsByFloor, floorOrder } = guestRoomsByFloor(rooms)
  const assignedCount = allBookingsForRequest.length

  return (
    <aside className="fg-panel" role="dialog" aria-label={`Booking — ${guestName}`}>
      <PanelHeader
        title={guestName}
        subtitle={`${dates} · ${nights} night${nights === 1 ? '' : 's'}`}
        status={request?.status ?? booking?.status ?? null}
        onClose={onClose}
      />

      <div className="fg-panel-scroll">
        {isAdmin && request && <RequestActions request={request} onClose={onClose} />}

        {isAdmin && request && requesterNotes && (
          <RequesterNotesSection requesterName={request.profiles?.full_name ?? null} notes={requesterNotes} />
        )}

        {request && adultsLine && (
          <GroupSection request={request} adultsLine={adultsLine} childrenForRequest={childrenForRequest} {...cots} />
        )}

        {isAdmin && isApproved && request && (
          <GuestListSection
            requestId={request.id}
            rooms={rooms}
            bookingGuests={bookingGuests}
            bedByCanonicalGuest={canonicalBedMap(rooms, allBookingsForRequest)}
            bookingsByBed={bookingsByBed}
            overlappingBookings={allOverlappingBookings}
            roomsByFloor={roomsByFloor}
            floorOrder={floorOrder}
            allGuestsForPicker={allGuestsForPicker}
            linkableProfiles={linkableProfilesForPicker}
          />
        )}

        {isAdmin && isApproved && request && (
          <BedAssignments
            requestId={request.id}
            assignedCount={assignedCount}
            totalSlots={request.adults + request.children}
            roomsByFloor={roomsByFloor}
            floorOrder={floorOrder}
            bookingsByBed={bookingsByBed}
            blockedBedOccupant={blockedBedOccupants(allOverlappingBookings)}
            bookingsForRequest={allBookingsForRequest}
          />
        )}

        {(isAdmin || profile.role === 'cleaner') &&
          isApproved &&
          request &&
          assignedCount > 0 &&
          templatesByRoom.size > 0 && (
            <PrearrivalChecklist
              requestId={request.id}
              rooms={rooms}
              templatesByRoom={templatesByRoom}
              checkedTemplateIds={checkedTemplateIds}
            />
          )}
      </div>
    </aside>
  )
}
