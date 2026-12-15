/** Shapes the House page passes into the booking slide-over. */

export type PanelProfile = { id: string; full_name: string; role: string }

export type PanelBooking = {
  id: string
  bed_id: string
  check_in: string
  check_out: string
  request_id: string | null
  guest_name: string | null
  guest_id?: string | null
  status: string
  beds: { room_id: string } | null
  profiles: { full_name: string } | null
}

export type PanelRequest = {
  id: string
  check_in: string
  check_out: string
  adults: number
  adults_sharing?: boolean
  children: number
  notes: string | null
  status: string
  requested_by: string
  profiles: { full_name: string } | null
}

export type PanelBed = { id: string; name: string; bed_type: string; room_id: string }

export type PanelRoom = {
  id: string
  name: string
  floor: number
  room_type: string
  is_owner_room: boolean
  can_fit_cot: boolean
  beds: PanelBed[]
}

export type ChildRow = {
  id: string
  request_id: string
  age_band: 'infant' | 'toddler' | 'child'
  sleep_arrangement: 'cot' | 'own_bed' | 'sharing_with_parent'
  position: number
}

export type PrearrivalTemplate = { id: string; room_id: string; name: string; position: number }

export type PrearrivalCheck = {
  id: string
  booking_request_id: string
  template_id: string
  room_id: string | null
}

export type RequesterNotes = {
  guest_id: string
  full_name: string
  dietary_notes: string | null
  allergies: string | null
  room_preference: string | null
  things_they_bring: string | null
  general_notes: string | null
}

export type BookingGuest = {
  guest_id: string
  full_name: string
  linked_profile_id: string | null
  position: number
}

export type PickerGuest = {
  id: string
  full_name: string
  linked: boolean
  role: string | null
}

export type LinkableProfile = { id: string; full_name: string; role: string }

export const AGE_LABEL: Record<ChildRow['age_band'], string> = {
  infant: 'Infant',
  toddler: 'Toddler',
  child: 'Child',
}

export const SLEEP_LABEL: Record<ChildRow['sleep_arrangement'], string> = {
  cot: 'Cot (guest brings)',
  own_bed: 'Own bed',
  sharing_with_parent: 'Sharing with parent',
}
