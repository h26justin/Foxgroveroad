import { formatDateRange, nightsBetween } from '@/lib/dates'
import type {
  BookingGuest,
  ChildRow,
  PanelBooking,
  PanelRequest,
  PanelRoom,
  PrearrivalCheck,
  PrearrivalTemplate,
  RequesterNotes,
} from './types'

/** Pure derivations for the booking panel (unit-tested). */

export type CanonicalBedInfo = {
  bed_id: string
  bed_label: string
  room_name: string
  booking_id: string
}

/** Header line: who, when, how long, and the adults summary. */
export function panelHeadline(booking: PanelBooking | null, request: PanelRequest | null) {
  // A tapped calendar bar shows THAT bed's guest; a strip item (request
  // only) shows the requester.
  const guestName = booking
    ? booking.guest_name ?? booking.profiles?.full_name ?? request?.profiles?.full_name ?? 'Unknown'
    : request?.profiles?.full_name ?? 'Unknown'
  const span = request ?? booking
  const dates = span ? formatDateRange(span.check_in, span.check_out) : ''
  const nights = span ? nightsBetween(span.check_in, span.check_out) : 0
  const adultsLine = request
    ? request.adults === 1
      ? '1 adult'
      : request.adults_sharing === false
        ? `${request.adults} adults · separate beds`
        : `${request.adults} adults · sharing`
    : null
  return { guestName, dates, nights, adultsLine }
}

/** Beds taken by OTHER bookings → occupant name (first one wins). */
export function blockedBedOccupants(overlapping: PanelBooking[]): Map<string, string> {
  const m = new Map<string, string>()
  for (const o of overlapping) {
    if (!o.bed_id || m.has(o.bed_id)) continue
    m.set(o.bed_id, o.guest_name || o.profiles?.full_name || 'Another guest')
  }
  return m
}

export function groupBy<T, K>(items: T[], key: (t: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>()
  for (const it of items) {
    const k = key(it)
    const list = m.get(k)
    if (list) list.push(it)
    else m.set(k, [it])
  }
  return m
}

/** Cots needed vs cot-capable rooms this booking occupies. */
export function cotSummary(
  children: ChildRow[],
  rooms: PanelRoom[],
  occupiedRoomIds: Set<string>,
) {
  const cotsNeeded = children.filter((c) => c.sleep_arrangement === 'cot').length
  const cotCapableOccupied = rooms.filter(
    (r) => occupiedRoomIds.has(r.id) && r.can_fit_cot !== false,
  ).length
  return {
    cotsNeeded,
    cotCapableOccupied,
    cotShortfall: Math.max(0, cotsNeeded - cotCapableOccupied),
  }
}

/** Guest rooms (non-owner bedrooms) grouped by floor, top floor first. */
export function guestRoomsByFloor(rooms: PanelRoom[]) {
  const guestRooms = rooms.filter((r) => !r.is_owner_room && r.room_type === 'bedroom')
  const roomsByFloor = groupBy(guestRooms, (r) => r.floor)
  const floorOrder = Array.from(roomsByFloor.keys()).sort((a, b) => b - a)
  return { roomsByFloor, floorOrder }
}

/** Where each canonical guest on this booking currently sleeps. */
export function canonicalBedMap(
  rooms: PanelRoom[],
  bookingsForRequest: PanelBooking[],
): Map<string, CanonicalBedInfo> {
  const labels = new Map<string, { bed_label: string; room_name: string }>()
  for (const r of rooms) {
    for (const b of r.beds ?? []) labels.set(b.id, { bed_label: b.name, room_name: r.name })
  }
  const m = new Map<string, CanonicalBedInfo>()
  for (const b of bookingsForRequest) {
    if (!b.guest_id) continue
    const l = labels.get(b.bed_id)
    m.set(b.guest_id, {
      bed_id: b.bed_id,
      bed_label: l?.bed_label ?? '?',
      room_name: l?.room_name ?? '?',
      booking_id: b.id,
    })
  }
  return m
}

/** Pre-arrival templates for rooms this booking occupies, by room. */
export function checklistByRoom(
  templates: PrearrivalTemplate[],
  checks: PrearrivalCheck[],
  occupiedRoomIds: Set<string>,
) {
  const templatesByRoom = groupBy(
    templates.filter((t) => occupiedRoomIds.has(t.room_id)),
    (t) => t.room_id,
  )
  const checkedTemplateIds = new Set(checks.map((c) => c.template_id))
  return { templatesByRoom, checkedTemplateIds }
}

export function hasAnyNotes(
  notes: Pick<
    RequesterNotes,
    'dietary_notes' | 'allergies' | 'room_preference' | 'things_they_bring' | 'general_notes'
  >,
): boolean {
  return Boolean(
    notes.dietary_notes ||
      notes.allergies ||
      notes.room_preference ||
      notes.things_they_bring ||
      notes.general_notes,
  )
}

/** Saved guests not already on this booking (for the "Pick saved" list). */
export function pickableGuests<T extends { id: string }>(
  all: T[],
  onBooking: BookingGuest[],
): T[] {
  const taken = new Set(onBooking.map((g) => g.guest_id))
  return all.filter((g) => !taken.has(g.id))
}
