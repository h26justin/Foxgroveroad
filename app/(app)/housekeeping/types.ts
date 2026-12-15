import type { RoomStatusInfo } from '@/lib/room-status'

/** Shapes the /housekeeping page hands to its client components. */

export type TaskStatus = 'overdue' | 'due' | 'scheduled' | 'turnaround' | 'no_schedule'
export type TaskKind = 'turnover' | 'recurring' | 'occupied_only'

/** One row of the cleaner_tasks_today view (after the page's overrides). */
export type DueTask = {
  id: string
  name: string
  notes: string | null
  frequency_days: number | null
  is_turnaround: boolean
  task_kind: TaskKind
  room_id: string
  room_name: string
  floor: number
  room_type: string
  last_completed_date: string | null
  room_state: 'occupied' | 'just_vacated' | 'idle'
  status: TaskStatus
  days_overdue: number | null
}

/** A task_completions row for today, with its template + room. */
export type Completion = {
  id: string
  completed_at: string
  completed_by: string | null
  task_template_id: string
  task_templates: {
    id: string
    name: string
    room_id: string
    task_kind: string
    rooms: { id: string; name: string } | null
  } | null
}

export type HousekeepingRoom = {
  id: string
  name: string
  floor: number
  room_type: string
}

export type RoomOrderRow = { room_id: string; position: number }

export type SortMode = 'most_due' | 'custom'

/** Soonest upcoming arrival in a room plus its pre-arrival checklist. */
export type PrearrivalInfo = {
  request_id: string
  check_in: string
  check_out: string
  guest_label: string
  templates: { id: string; name: string; position: number }[]
  checkedTemplateIds: string[]
}

export type { RoomStatusInfo }
