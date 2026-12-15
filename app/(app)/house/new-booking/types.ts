/** Shapes shared by the new-booking form. */

export type Guest = {
  id: string
  full_name: string
  linked: boolean
  role: string | null
}
export type LinkableProfile = { id: string; full_name: string; role: string }
export type Room = {
  id: string
  name: string
  floor: number
  is_owner_room: boolean
}

export type GuestRow = {
  // Local UI key
  rowKey: string
  // What the user typed
  name: string
  // If the typed name exactly matches an existing guest's name, we
  // resolve to that id. Otherwise this stays null and the server creates
  // a new guest record on submit.
  matchedGuestId: string | null
  // Optional: when typing a new name, admin can link to an account
  linkProfileId: string | null
  // Optional: per-guest room to auto-assign to. '' = no auto-assign,
  // admin picks the bed later from the panel.
  roomId: string
}
