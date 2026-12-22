import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isMissingSchemaError } from '@/lib/types/new-tables'
import type {
  Gathering,
  GatheringGuest,
  GatheringItem,
  GatheringTask,
  ItemRecipe,
  ItemTableware,
  Recipe,
  Tableware,
} from '@/lib/types/gatherings'
import { addDays, guestPlan, mealCount, tableSetting, type SettingLine } from './logic'

export const GATHERING_COLS = 'id, name, starts_on, ends_on, description, guest_visible'
export const GUEST_COLS =
  'id, gathering_id, guest_id, booking_request_id, name, is_child, rsvp, staying, offsite_place, diet, arrives_on, arrives_time, arrives_by_flight, arrives_detail, leaves_on, leaves_time, leaves_by_flight, leaves_detail, needs_taxi, notes, invite_token'
export const ITEM_COLS =
  'id, gathering_id, day, at_time, kind, title, details, guest_visible, attendee_ids, hosts_eating, covers, lay_by, table_notes'
export const RECIPE_COLS = 'id, title, category, serves, diet_notes, ingredients, method, timeline'

/** Loads everything the gathering page needs. null = no such gathering. */
export async function loadGathering(id: string) {
  const supabase = await createClient()
  const [g, guests, items, tasks, tableware, recipes] = await Promise.all([
    supabase.from('gatherings').select(GATHERING_COLS).eq('id', id).maybeSingle(),
    supabase.from('gathering_guests').select(GUEST_COLS).eq('gathering_id', id).order('created_at').order('name'),
    supabase.from('gathering_items').select(ITEM_COLS).eq('gathering_id', id).order('day').order('at_time', { nullsFirst: true }),
    supabase
      .from('gathering_tasks')
      .select('id, gathering_id, list, title, notes, assigned_to, due_on, done_at')
      .eq('gathering_id', id)
      .order('due_on', { nullsFirst: false })
      .order('created_at'),
    supabase.from('tableware').select('id, name, category, quantity, location, notes').order('category').order('name'),
    supabase.from('recipes').select(RECIPE_COLS).order('title'),
  ])
  if (!g.data) return null
  const itemRows = (items.data ?? []) as GatheringItem[]
  const guestRows = (guests.data ?? []) as GatheringGuest[]
  const ids = itemRows.map((i) => i.id)
  const requestIds = [...new Set(guestRows.map((x) => x.booking_request_id).filter((x): x is string => !!x))]
  const [settings, itemRecipes, beds] = await Promise.all([
    ids.length ? supabase.from('gathering_item_tableware').select('item_id, tableware_id, per_person, extra').in('item_id', ids) : { data: [] },
    ids.length ? supabase.from('gathering_item_recipes').select('item_id, recipe_id').in('item_id', ids) : { data: [] },
    requestIds.length
      ? supabase
          .from('bookings')
          .select('request_id, guest_id, beds:beds!bookings_bed_id_fkey(rooms:rooms!beds_room_id_fkey(name))')
          .in('request_id', requestIds)
          .eq('status', 'approved')
      : { data: [] },
  ])

  // Rooms per guest where the booking says so, else every room on the booking.
  type BedRow = { request_id: string; guest_id: string | null; beds: { rooms: { name: string } | null } | null }
  const bedRows = (beds.data ?? []) as unknown as BedRow[]
  const rooms: Record<string, string> = {}
  for (const x of guestRows) {
    if (!x.booking_request_id) continue
    const all = bedRows.filter((b) => b.request_id === x.booking_request_id)
    const own = all.filter((b) => b.guest_id && b.guest_id === x.guest_id)
    const names = new Set((own.length ? own : all).map((b) => b.beds?.rooms?.name).filter(Boolean))
    if (names.size) rooms[x.id] = [...names].join(', ')
  }

  return {
    gathering: g.data as Gathering,
    guests: guestRows,
    items: itemRows,
    tasks: (tasks.data ?? []) as GatheringTask[],
    tableware: (tableware.data ?? []) as Tableware[],
    recipes: (recipes.data ?? []) as Recipe[],
    settings: (settings.data ?? []) as ItemTableware[],
    itemRecipes: (itemRecipes.data ?? []) as ItemRecipe[],
    rooms,
  }
}
export type GatheringData = NonNullable<Awaited<ReturnType<typeof loadGathering>>>

export type TableToLay = {
  id: string
  gathering_id: string
  day: string
  at_time: string | null
  lay_by: string | null
  title: string
  covers: number
  unconfirmed: number
  table_notes: string | null
  lines: SettingLine[]
}

/** Housekeeping: staff tasks due (or late) and tables to lay, today and tomorrow. */
export async function loadStaffBrief(today: string): Promise<{ tasks: GatheringTask[]; tables: TableToLay[] }> {
  const supabase = await createClient()
  const tomorrow = addDays(today, 1)
  const [tasks, items] = await Promise.all([
    supabase
      .from('gathering_tasks')
      .select('id, gathering_id, list, title, notes, assigned_to, due_on, done_at')
      .eq('list', 'staff')
      .is('done_at', null)
      .lte('due_on', tomorrow)
      .order('due_on'),
    supabase.from('gathering_items').select(ITEM_COLS).eq('kind', 'meal').gte('day', today).lte('day', tomorrow).order('day').order('at_time'),
  ])
  if (tasks.error || items.error) return { tasks: [], tables: [] }
  const itemRows = (items.data ?? []) as GatheringItem[]
  if (itemRows.length === 0) return { tasks: (tasks.data ?? []) as GatheringTask[], tables: [] }
  const [guests, settings, tableware] = await Promise.all([
    supabase.from('gathering_guests').select(GUEST_COLS).in('gathering_id', [...new Set(itemRows.map((i) => i.gathering_id))]),
    supabase.from('gathering_item_tableware').select('item_id, tableware_id, per_person, extra').in('item_id', itemRows.map((i) => i.id)),
    supabase.from('tableware').select('id, name, category, quantity, location, notes'),
  ])
  const guestRows = (guests.data ?? []) as GatheringGuest[]
  const settingRows = (settings.data ?? []) as ItemTableware[]
  const tables = itemRows
    .map((it) => {
      const c = mealCount(it, guestRows.filter((g) => g.gathering_id === it.gathering_id))
      return {
        id: it.id,
        gathering_id: it.gathering_id,
        day: it.day,
        at_time: it.at_time,
        lay_by: it.lay_by,
        title: it.title,
        covers: c.covers,
        unconfirmed: c.unconfirmed,
        table_notes: it.table_notes,
        lines: tableSetting(c.covers, settingRows.filter((s) => s.item_id === it.id), (tableware.data ?? []) as Tableware[]),
      }
    })
    // Meals out, takeaways etc. have no table details: nothing to lay.
    .filter((t) => t.lines.length > 0 || t.lay_by || t.table_notes)
  return { tasks: (tasks.data ?? []) as GatheringTask[], tables }
}

/** The gathering happening now, or the next one starting within 60 days. */
export async function nextGathering(today: string): Promise<Gathering | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('gatherings')
    .select(GATHERING_COLS)
    .gte('ends_on', today)
    .lte('starts_on', addDays(today, 60))
    .order('starts_on')
    .limit(1)
  return ((data ?? [])[0] as Gathering | undefined) ?? null
}

/**
 * Plan for a booking's arrival page. Service role: the caller must already
 * have validated the booking's token. Returns [] unless the hosts have
 * switched on "guests can see the plan".
 */
export async function planForBooking(requestId: string, checkIn: string, checkOut: string) {
  const admin = createAdminClient()
  const { data: party, error } = await admin.from('gathering_guests').select(GUEST_COLS).eq('booking_request_id', requestId)
  if (error) {
    if (!isMissingSchemaError(error)) console.error('[gatherings] plan lookup failed:', error.message)
    return []
  }
  const guests = (party ?? []) as GatheringGuest[]
  if (guests.length === 0) return []
  return planForParty(guests, { from: checkIn, to: checkOut })
}

/** Service role; see planForBooking. */
export async function planForParty(party: GatheringGuest[], range?: { from: string; to: string }) {
  const admin = createAdminClient()
  const ids = [...new Set(party.map((g) => g.gathering_id))]
  const { data: flag } = await admin.from('feature_flags').select('enabled').eq('name', 'gatherings').maybeSingle()
  if (flag?.enabled === false) return []
  const { data: gs } = await admin.from('gatherings').select(GATHERING_COLS).in('id', ids).eq('guest_visible', true).order('starts_on')
  const gatherings = (gs ?? []) as Gathering[]
  if (gatherings.length === 0) return []
  const { data: items } = await admin
    .from('gathering_items')
    .select(ITEM_COLS)
    .in('gathering_id', gatherings.map((g) => g.id))
    .eq('guest_visible', true)
    .order('day')
    .order('at_time')
  return gatherings.map((g) => ({
    name: g.name,
    days: guestPlan(
      ((items ?? []) as GatheringItem[]).filter((i) => i.gathering_id === g.id),
      party.filter((p) => p.gathering_id === g.id),
      range ?? { from: g.starts_on, to: g.ends_on },
    ),
  }))
}
