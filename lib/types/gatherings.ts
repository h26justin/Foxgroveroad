// Row types for db/12_gatherings.sql (not in database.types.ts until the
// migration is applied and types are regenerated).

export type Rsvp = 'invited' | 'yes' | 'maybe' | 'no'
export type Staying = 'house' | 'offsite' | 'day'
export type ItemKind = 'meal' | 'outing' | 'delivery' | 'collection' | 'other'
export type TaskList = 'todo' | 'shopping' | 'order' | 'staff'

export type Gathering = {
  id: string
  name: string
  starts_on: string
  ends_on: string
  description: string | null
  guest_visible: boolean
}

export type GatheringGuest = {
  id: string
  gathering_id: string
  guest_id: string | null
  booking_request_id: string | null
  name: string
  is_child: boolean
  rsvp: Rsvp
  staying: Staying
  offsite_place: string | null
  diet: string | null
  arrives_on: string | null
  arrives_time: string | null
  arrives_by_flight: boolean
  arrives_detail: string | null
  leaves_on: string | null
  leaves_time: string | null
  leaves_by_flight: boolean
  leaves_detail: string | null
  needs_taxi: boolean
  notes: string | null
  invite_token: string | null
}

export type GatheringItem = {
  id: string
  gathering_id: string
  day: string
  at_time: string | null
  kind: ItemKind
  title: string
  details: string | null
  guest_visible: boolean
  attendee_ids: string[] | null
  hosts_eating: number
  covers: number | null
  lay_by: string | null
  table_notes: string | null
}

export type GatheringTask = {
  id: string
  gathering_id: string
  list: TaskList
  title: string
  notes: string | null
  assigned_to: string | null
  due_on: string | null
  done_at: string | null
}

export type Tableware = {
  id: string
  name: string
  category: string | null
  quantity: number
  location: string | null
  notes: string | null
}
export type ItemTableware = { item_id: string; tableware_id: string; per_person: number; extra: number }

export type TimelineStep = { before: number; text: string }
export type Recipe = {
  id: string
  title: string
  category: string | null
  serves: number | null
  diet_notes: string | null
  ingredients: string
  method: string
  timeline: TimelineStep[]
}
export type ItemRecipe = { item_id: string; recipe_id: string }
