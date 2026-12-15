'use client'

import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { Icon } from '@/components/ui'
import { floorLabel } from '@/lib/floors'
import {
  assignCanonicalGuestToBed,
  removeGuestFromBookingList,
  restoreGuestToBookingList,
} from '../actions'
import AddGuestForm from './AddGuestForm'
import { pickableGuests, type CanonicalBedInfo } from './panel-model'
import { usePanelRunner } from './usePanelRunner'
import type {
  BookingGuest,
  LinkableProfile,
  PanelBooking,
  PanelRoom,
  PickerGuest,
} from './types'

const CARD = {
  border: '1px solid var(--color-warm)',
  borderRadius: 8,
  background: 'var(--color-cream)',
} as const

/** "On this booking": the canonical guest list and per-guest bed assignment. */
export default function GuestListSection({
  requestId,
  rooms,
  bookingGuests,
  bedByCanonicalGuest,
  bookingsByBed,
  overlappingBookings,
  roomsByFloor,
  floorOrder,
  allGuestsForPicker,
  linkableProfiles,
}: {
  requestId: string
  rooms: PanelRoom[]
  bookingGuests: BookingGuest[]
  bedByCanonicalGuest: Map<string, CanonicalBedInfo>
  bookingsByBed: Map<string, PanelBooking[]>
  overlappingBookings: PanelBooking[]
  roomsByFloor: Map<number, PanelRoom[]>
  floorOrder: number[]
  allGuestsForPicker: PickerGuest[]
  linkableProfiles: LinkableProfile[]
}) {
  const { run, toast } = usePanelRunner()
  const [adding, setAdding] = useState(false)
  const [assigningGuestId, setAssigningGuestId] = useState<string | null>(null)

  function assign(guestId: string, bedId: string) {
    setAssigningGuestId(null)
    run(() => assignCanonicalGuestToBed(requestId, guestId, bedId))
  }

  // No confirm: removal shows an Undo toast that restores the guest-list
  // entry (the bed assignment is not restored — the follow-up says so).
  function remove(guestId: string, name: string) {
    run(
      () => removeGuestFromBookingList(requestId, guestId),
      () =>
        toast.success(`Removed ${name}`, {
          onUndo: () =>
            run(
              () => restoreGuestToBookingList(requestId, guestId),
              () => toast.info(`Restored ${name}. Bed wasn't reassigned — pick one if needed.`),
            ),
        }),
    )
  }

  return (
    <div className="fg-panel-section">
      <div className="flex items-center justify-between mb-2">
        <h3 className="fg-section-label" style={{ marginBottom: 0 }}>
          On this booking ({bookingGuests.length} guest{bookingGuests.length === 1 ? '' : 's'})
        </h3>
        {!adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="fg-btn-gold text-xs"
            style={{ width: 'auto', padding: '6px 10px' }}
          >
            + Add guest
          </button>
        )}
      </div>

      <p className="text-xs fg-mono mb-3" style={{ color: 'var(--color-muted)' }}>
        {bookingGuests.length === 0 ? (
          <>
            No canonical guests attached yet. The bed pills below still work — you can add legacy guests via
            the bed assignments grid. To use the new flow, click &ldquo;+ Add guest&rdquo;.
          </>
        ) : (
          <>Click &ldquo;Assign bed&rdquo; on an unassigned guest to put them somewhere. × removes them from the booking.</>
        )}
      </p>

      {adding && (
        <AddGuestForm
          requestId={requestId}
          rooms={rooms}
          pickableGuests={pickableGuests(allGuestsForPicker, bookingGuests)}
          linkableProfiles={linkableProfiles}
          onClose={() => setAdding(false)}
        />
      )}

      {bookingGuests.length > 0 && (
        <div className="space-y-2">
          {bookingGuests.map((g) => {
            const bed = bedByCanonicalGuest.get(g.guest_id)
            const isAssigning = assigningGuestId === g.guest_id
            return (
              <div key={g.guest_id} className="p-3" style={CARD}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-sm" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-ink)' }}>
                    {g.full_name}
                  </div>
                  <div className="flex items-center gap-2">
                    {bed ? (
                      <span
                        className="text-xs fg-mono inline-flex items-center gap-1"
                        style={{ color: 'var(--color-muted)' }}
                      >
                        <Icon icon={Check} size={12} /> {bed.room_name} · {bed.bed_label}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAssigningGuestId(isAssigning ? null : g.guest_id)}
                        className="fg-btn-ghost text-xs"
                        style={{ width: 'auto', padding: '4px 10px', color: 'var(--color-amber)' }}
                      >
                        {isAssigning ? 'Cancel' : 'Assign bed'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => remove(g.guest_id, g.full_name)}
                      aria-label={`Remove ${g.full_name} from booking`}
                      style={{
                        background: 'transparent',
                        color: 'var(--color-red)',
                        border: 'none',
                        padding: '4px 8px',
                        cursor: 'pointer',
                      }}
                    >
                      <Icon icon={X} size={16} />
                    </button>
                  </div>
                </div>

                {isAssigning && !bed && (
                  <BedPicker
                    guestName={g.full_name}
                    roomsByFloor={roomsByFloor}
                    floorOrder={floorOrder}
                    bookingsByBed={bookingsByBed}
                    overlappingBookings={overlappingBookings}
                    onPick={(bedId) => assign(g.guest_id, bedId)}
                  />
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/**
 * Bed buttons grouped by floor. Beds taken by other bookings are disabled;
 * beds already holding someone from THIS booking show "+share" (couples
 * sharing is the common case, so no confirm).
 */
function BedPicker({
  guestName,
  roomsByFloor,
  floorOrder,
  bookingsByBed,
  overlappingBookings,
  onPick,
}: {
  guestName: string
  roomsByFloor: Map<number, PanelRoom[]>
  floorOrder: number[]
  bookingsByBed: Map<string, PanelBooking[]>
  overlappingBookings: PanelBooking[]
  onPick: (bedId: string) => void
}) {
  const takenByOther = new Set(overlappingBookings.map((b) => b.bed_id))
  return (
    <div className="mt-3">
      <p className="text-xs fg-mono mb-2" style={{ color: 'var(--color-muted)' }}>
        Tap a bed to assign {guestName}:
      </p>
      <div className="space-y-2">
        {floorOrder.map((floor) => (
          <div key={floor}>
            <div className="text-[10px] fg-mono mb-1" style={{ color: 'var(--color-muted)' }}>
              {floorLabel(floor)}
            </div>
            <div className="flex flex-wrap gap-1">
              {(roomsByFloor.get(floor) ?? []).flatMap((room) =>
                room.beds.map((bedOpt) => {
                  const disabled = takenByOther.has(bedOpt.id)
                  const sameBooking = bookingsByBed.get(bedOpt.id) ?? []
                  const sharingWith =
                    sameBooking.length > 0 ? sameBooking.map((p) => p.guest_name ?? 'Guest').join(', ') : null
                  return (
                    <button
                      key={bedOpt.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => onPick(bedOpt.id)}
                      className="text-xs fg-mono"
                      style={{
                        padding: '4px 8px',
                        border: '1px solid var(--color-warm)',
                        borderRadius: 6,
                        background: disabled
                          ? 'var(--color-warm)'
                          : sharingWith
                            ? 'var(--color-gold-tint)'
                            : 'var(--color-surface)',
                        color: disabled ? 'var(--color-muted)' : 'var(--color-ink)',
                        cursor: disabled ? 'not-allowed' : 'pointer',
                      }}
                      title={sharingWith ? `Currently: ${sharingWith}` : undefined}
                    >
                      {room.name} · {bedOpt.name}
                      {sharingWith && (
                        <span style={{ marginLeft: 6, color: 'var(--color-amber)', fontSize: 10 }}>+share</span>
                      )}
                    </button>
                  )
                }),
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
