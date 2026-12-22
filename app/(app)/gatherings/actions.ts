'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { APPROVED_ROLES, requireRole } from '@/lib/auth'
import { isFeatureEnabled } from '@/lib/feature-flags'
import { createClient } from '@/lib/supabase/server'
import { isMissingSchemaError } from '@/lib/types/new-tables'
import { addDays, parseTimeline } from '@/lib/gatherings/logic'
import { GUEST_COLS, ITEM_COLS } from '@/lib/gatherings/data'
import type { GatheringGuest, GatheringItem, GatheringTask, ItemRecipe, ItemTableware } from '@/lib/types/gatherings'

type Result = { ok?: true; error?: string; id?: string }

const uuid = z.string().uuid()
const text = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`).transform((v) => v || null)
const required = (label: string, max: number) => z.string().trim().min(1, `${label} is required`).max(max)
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date')
const optDate = z.union([z.literal(''), date]).transform((v) => v || null)
const optTime = z.union([z.literal(''), z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Invalid time')]).transform((v) => v || null)
const bool = z.string().transform((v) => v === 'on')
const optInt = (max: number) =>
  z.string().transform((v) => (v.trim() === '' ? null : Number(v))).refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= max), `Enter a whole number up to ${max}`)

/** Hosts = admin + family. Every write goes through here, then RLS. */
async function hosts() {
  const profile = await requireRole(['admin', 'family'])
  if (!(await isFeatureEnabled('gatherings'))) throw new Error('Gatherings are switched off')
  return { profile, supabase: await createClient() }
}

function fail(error: { code?: string; message: string }): Result {
  return { error: isMissingSchemaError(error) ? 'Run db/12_gatherings.sql to enable gatherings.' : error.message }
}
function done(id?: string): Result {
  revalidatePath('/gatherings', 'layout')
  revalidatePath('/housekeeping')
  revalidatePath('/dashboard')
  return { ok: true, id }
}
function parse<S extends z.ZodRawShape>(shape: S, fd: FormData) {
  const raw = Object.fromEntries(Object.keys(shape).map((k) => [k, String(fd.get(k) ?? '')]))
  return z.object(shape).safeParse(raw)
}
const firstIssue = (e: z.ZodError): Result => ({ error: e.issues[0]?.message ?? 'Please check the form' })

// ─── Gatherings ─────────────────────────────────────────────────────────────

const gatheringShape = {
  name: required('Name', 120),
  starts_on: date,
  ends_on: date,
  description: text(1000),
  guest_visible: bool,
}

export async function saveGathering(id: string | null, fd: FormData): Promise<Result> {
  const { profile, supabase } = await hosts()
  if (id && !uuid.safeParse(id).success) return { error: 'Invalid gathering' }
  const p = parse(gatheringShape, fd)
  if (!p.success) return firstIssue(p.error)
  if (p.data.ends_on < p.data.starts_on) return { error: 'The last day is before the first day' }
  if (addDays(p.data.starts_on, 90) < p.data.ends_on) return { error: 'A gathering can be up to 90 days long' }
  const res = id
    ? await supabase.from('gatherings').update(p.data).eq('id', id).select('id').single()
    : await supabase.from('gatherings').insert({ ...p.data, created_by: profile.id }).select('id').single()
  if (res.error) return fail(res.error)
  return done(res.data.id)
}

export async function deleteGathering(id: string): Promise<Result> {
  const { supabase } = await hosts()
  if (!uuid.safeParse(id).success) return { error: 'Invalid gathering' }
  const { error } = await supabase.from('gatherings').delete().eq('id', id)
  return error ? fail(error) : done()
}

/**
 * Start a new gathering from an old one. The plan, table settings, recipes and
 * lists move to the new dates (un-ticked). Guests come across as "invited"
 * with no travel, and nothing is visible to guests until switched on.
 */
export async function copyGathering(sourceId: string, fd: FormData): Promise<Result> {
  const { profile, supabase } = await hosts()
  if (!uuid.safeParse(sourceId).success) return { error: 'Invalid gathering' }
  const p = parse({ name: gatheringShape.name, starts_on: date, with_guests: bool }, fd)
  if (!p.success) return firstIssue(p.error)

  const [src, guests, items, tasks] = await Promise.all([
    supabase.from('gatherings').select('starts_on, ends_on, description').eq('id', sourceId).maybeSingle(),
    supabase.from('gathering_guests').select(GUEST_COLS).eq('gathering_id', sourceId).order('created_at'),
    supabase.from('gathering_items').select(ITEM_COLS).eq('gathering_id', sourceId),
    supabase.from('gathering_tasks').select('list, title, notes, assigned_to, due_on').eq('gathering_id', sourceId).order('created_at'),
  ])
  for (const r of [src, guests, items, tasks]) if (r.error) return fail(r.error)
  if (!src.data) return { error: 'Gathering not found' }
  const offset = Math.round((Date.parse(p.data.starts_on) - Date.parse(src.data.starts_on)) / 864e5)
  const itemRows = (items.data ?? []) as GatheringItem[]
  const guestRows = p.data.with_guests ? ((guests.data ?? []) as GatheringGuest[]) : []

  const created = await supabase
    .from('gatherings')
    .insert({
      name: p.data.name,
      starts_on: p.data.starts_on,
      ends_on: addDays(src.data.ends_on, offset),
      description: src.data.description,
      created_by: profile.id,
    })
    .select('id')
    .single()
  if (created.error) return fail(created.error)
  const newId = created.data.id as string
  const undo = async (e: { code?: string; message: string }) => {
    await supabase.from('gatherings').delete().eq('id', newId)
    return fail(e)
  }

  const guestIds = new Map(guestRows.map((g) => [g.id, crypto.randomUUID()]))
  if (guestRows.length) {
    const { error } = await supabase.from('gathering_guests').insert(
      guestRows.map((g) => ({
        id: guestIds.get(g.id),
        gathering_id: newId,
        guest_id: g.guest_id,
        name: g.name,
        is_child: g.is_child,
        staying: g.staying,
        diet: g.diet,
      })),
    )
    if (error) return undo(error)
  }

  const itemIds = new Map(itemRows.map((i) => [i.id, crypto.randomUUID()]))
  if (itemRows.length) {
    const { error } = await supabase.from('gathering_items').insert(
      itemRows.map((i) => {
        const who = i.attendee_ids?.map((x) => guestIds.get(x)).filter((x): x is string => !!x)
        return {
          ...i,
          id: itemIds.get(i.id),
          gathering_id: newId,
          day: addDays(i.day, offset),
          attendee_ids: who?.length ? who : null,
          covers: null, // depends on who comes this time
        }
      }),
    )
    if (error) return undo(error)
    const [ware, recs] = await Promise.all([
      supabase.from('gathering_item_tableware').select('item_id, tableware_id, per_person, extra').in('item_id', [...itemIds.keys()]),
      supabase.from('gathering_item_recipes').select('item_id, recipe_id').in('item_id', [...itemIds.keys()]),
    ])
    const remap = <T extends { item_id: string }>(rows: T[] | null) => (rows ?? []).map((r) => ({ ...r, item_id: itemIds.get(r.item_id)! }))
    const wareRows = remap(ware.data as ItemTableware[] | null)
    const recRows = remap(recs.data as ItemRecipe[] | null)
    if (wareRows.length) {
      const { error: e } = await supabase.from('gathering_item_tableware').insert(wareRows)
      if (e) return undo(e)
    }
    if (recRows.length) {
      const { error: e } = await supabase.from('gathering_item_recipes').insert(recRows)
      if (e) return undo(e)
    }
  }

  const taskRows = (tasks.data ?? []) as Pick<GatheringTask, 'list' | 'title' | 'notes' | 'assigned_to' | 'due_on'>[]
  if (taskRows.length) {
    const { error } = await supabase
      .from('gathering_tasks')
      .insert(taskRows.map((t) => ({ ...t, gathering_id: newId, due_on: t.due_on ? addDays(t.due_on, offset) : null })))
    if (error) return undo(error)
  }
  return done(newId)
}

// ─── Guests ─────────────────────────────────────────────────────────────────

const guestShape = {
  name: required('Name', 120),
  is_child: bool,
  rsvp: z.enum(['invited', 'yes', 'maybe', 'no']),
  staying: z.enum(['house', 'offsite', 'day']),
  offsite_place: text(200),
  diet: text(500),
  arrives_on: optDate,
  arrives_time: optTime,
  arrives_by_flight: bool,
  arrives_detail: text(200),
  leaves_on: optDate,
  leaves_time: optTime,
  leaves_by_flight: bool,
  leaves_detail: text(200),
  needs_taxi: bool,
  notes: text(1000),
}

export async function saveGuest(gatheringId: string, id: string | null, fd: FormData): Promise<Result> {
  const { supabase } = await hosts()
  if (!uuid.safeParse(gatheringId).success || (id && !uuid.safeParse(id).success)) return { error: 'Invalid guest' }
  const p = parse(guestShape, fd)
  if (!p.success) return firstIssue(p.error)
  if (p.data.arrives_on && p.data.leaves_on && p.data.leaves_on < p.data.arrives_on) return { error: 'They leave before they arrive' }
  const { error } = id
    ? await supabase.from('gathering_guests').update(p.data).eq('id', id).eq('gathering_id', gatheringId)
    : await supabase.from('gathering_guests').insert({ ...p.data, gathering_id: gatheringId })
  return error ? fail(error) : done()
}

export async function deleteGuest(id: string): Promise<Result> {
  const { supabase } = await hosts()
  if (!uuid.safeParse(id).success) return { error: 'Invalid guest' }
  const { data: g, error: readErr } = await supabase.from('gathering_guests').select('gathering_id').eq('id', id).maybeSingle()
  if (readErr) return fail(readErr)
  if (!g) return { error: 'Guest not found' }
  // Take them off any "only these people" items first.
  const { data: items } = await supabase.from('gathering_items').select('id, attendee_ids').eq('gathering_id', g.gathering_id).contains('attendee_ids', [id])
  for (const it of (items ?? []) as { id: string; attendee_ids: string[] }[]) {
    const { error } = await supabase.from('gathering_items').update({ attendee_ids: it.attendee_ids.filter((x) => x !== id) }).eq('id', it.id)
    if (error) return fail(error)
  }
  const { error } = await supabase.from('gathering_guests').delete().eq('id', id)
  return error ? fail(error) : done()
}

/** Creates (once) the private link a guest uses to RSVP. Returns the token. */
export async function createInvite(id: string): Promise<Result & { token?: string }> {
  const { supabase } = await hosts()
  if (!uuid.safeParse(id).success) return { error: 'Invalid guest' }
  const token = randomBytes(24).toString('hex')
  const { error } = await supabase.from('gathering_guests').update({ invite_token: token }).eq('id', id).is('invite_token', null)
  if (error) return fail(error)
  const { data } = await supabase.from('gathering_guests').select('invite_token').eq('id', id).maybeSingle()
  if (!data?.invite_token) return { error: 'Guest not found' }
  return { ...done(), token: data.invite_token }
}

/** Adds people from approved house bookings that overlap the gathering. */
export async function addGuestsFromBookings(gatheringId: string): Promise<Result & { added?: number }> {
  const { supabase } = await hosts()
  if (!uuid.safeParse(gatheringId).success) return { error: 'Invalid gathering' }
  const { data: g } = await supabase.from('gatherings').select('starts_on, ends_on').eq('id', gatheringId).maybeSingle()
  if (!g) return { error: 'Gathering not found' }
  const [requests, existing] = await Promise.all([
    supabase
      .from('booking_requests')
      .select(
        'id, check_in, check_out, children, requester:profiles!booking_requests_requested_by_fkey(full_name), booking_request_guests(guest_id, position, guests(full_name, dietary_notes, allergies))',
      )
      .eq('status', 'approved')
      .lte('check_in', g.ends_on)
      .gt('check_out', g.starts_on),
    supabase.from('gathering_guests').select('guest_id, booking_request_id').eq('gathering_id', gatheringId),
  ])
  if (requests.error) return fail(requests.error)
  if (existing.error) return fail(existing.error)
  type Req = {
    id: string
    check_in: string
    check_out: string
    children: number
    requester: { full_name: string } | null
    booking_request_guests: { guest_id: string; position: number; guests: { full_name: string; dietary_notes: string | null; allergies: string | null } | null }[]
  }
  const have = (existing.data ?? []) as { guest_id: string | null; booking_request_id: string | null }[]
  const rows: Record<string, unknown>[] = []
  for (const r of (requests.data ?? []) as unknown as Req[]) {
    const base = { gathering_id: gatheringId, booking_request_id: r.id, rsvp: 'yes', staying: 'house', arrives_on: r.check_in, leaves_on: r.check_out }
    const named = [...r.booking_request_guests].sort((a, b) => a.position - b.position)
    for (const x of named) {
      if (!x.guests || have.some((h) => h.guest_id === x.guest_id) || rows.some((h) => h.guest_id === x.guest_id)) continue
      const diet = [x.guests.dietary_notes, x.guests.allergies && `Allergies: ${x.guests.allergies}`].filter(Boolean).join('. ')
      rows.push({ ...base, guest_id: x.guest_id, name: x.guests.full_name, diet: diet.slice(0, 500) || null, is_child: false })
    }
    if (have.some((h) => h.booking_request_id === r.id)) continue
    const lead = named[0]?.guests?.full_name ?? r.requester?.full_name ?? 'Guest'
    if (named.length === 0) rows.push({ ...base, guest_id: null, name: lead, diet: null, is_child: false })
    for (let i = 1; i <= r.children; i++)
      rows.push({ ...base, guest_id: null, name: `${lead}’s child${r.children > 1 ? ` ${i}` : ''}`, diet: null, is_child: true })
  }
  if (rows.length) {
    const { error } = await supabase.from('gathering_guests').insert(rows)
    if (error) return fail(error)
  }
  return { ...done(), added: rows.length }
}

// ─── Day plan ───────────────────────────────────────────────────────────────

const itemShape = {
  day: date,
  at_time: optTime,
  kind: z.enum(['meal', 'outing', 'delivery', 'collection', 'other']),
  title: required('Title', 200),
  details: text(2000),
  guest_visible: bool,
  who: z.enum(['all', 'some']),
  hosts_eating: optInt(50),
  covers: optInt(500),
  lay_by: optTime,
  table_notes: text(1000),
}

export async function saveItem(gatheringId: string, id: string | null, fd: FormData): Promise<Result> {
  const { supabase } = await hosts()
  if (!uuid.safeParse(gatheringId).success || (id && !uuid.safeParse(id).success)) return { error: 'Invalid item' }
  const p = parse(itemShape, fd)
  if (!p.success) return firstIssue(p.error)
  const { who, hosts_eating, ...v } = p.data
  const { data: g } = await supabase.from('gatherings').select('starts_on, ends_on').eq('id', gatheringId).maybeSingle()
  if (!g) return { error: 'Gathering not found' }
  if (v.day < g.starts_on || v.day > g.ends_on) return { error: 'That day is outside the gathering' }

  const attendee_ids = who === 'some' ? fd.getAll('attendee').map(String).filter((x) => uuid.safeParse(x).success) : null
  const meal = v.kind === 'meal'
  const row = {
    ...v,
    gathering_id: gatheringId,
    attendee_ids,
    hosts_eating: hosts_eating ?? 2,
    ...(meal ? {} : { covers: null, lay_by: null, table_notes: null }),
  }
  const res = id
    ? await supabase.from('gathering_items').update(row).eq('id', id).eq('gathering_id', gatheringId).select('id').single()
    : await supabase.from('gathering_items').insert(row).select('id').single()
  if (res.error) return fail(res.error)
  const itemId = res.data.id as string

  // Replace the meal's table setting and recipes with what the form holds.
  const ware: ItemTableware[] = meal
    ? fd.getAll('ware').map(String).filter((x) => uuid.safeParse(x).success).map((t) => ({
        item_id: itemId,
        tableware_id: t,
        per_person: clamp(Number(fd.get(`per_${t}`) ?? 1), 0, 99),
        extra: Math.round(clamp(Number(fd.get(`extra_${t}`) ?? 0), 0, 500)),
      }))
    : []
  const recipes: ItemRecipe[] = meal ? fd.getAll('recipe').map(String).filter((x) => uuid.safeParse(x).success).map((r) => ({ item_id: itemId, recipe_id: r })) : []
  const cleared = await Promise.all([
    supabase.from('gathering_item_tableware').delete().eq('item_id', itemId),
    supabase.from('gathering_item_recipes').delete().eq('item_id', itemId),
  ])
  for (const c of cleared) if (c.error) return fail(c.error)
  if (ware.length) {
    const { error } = await supabase.from('gathering_item_tableware').insert(ware)
    if (error) return fail(error)
  }
  if (recipes.length) {
    const { error } = await supabase.from('gathering_item_recipes').insert(recipes)
    if (error) return fail(error)
  }
  return done(itemId)
}

function clamp(n: number, min: number, max: number) {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min
}

export async function deleteItem(id: string): Promise<Result> {
  const { supabase } = await hosts()
  if (!uuid.safeParse(id).success) return { error: 'Invalid item' }
  const { error } = await supabase.from('gathering_items').delete().eq('id', id)
  return error ? fail(error) : done()
}

// ─── Lists ──────────────────────────────────────────────────────────────────

const taskShape = {
  list: z.enum(['todo', 'shopping', 'order', 'staff']),
  title: required('Title', 300),
  notes: text(1000),
  assigned_to: z.union([z.literal(''), uuid]).transform((v) => v || null),
  due_on: optDate,
}

export async function saveTask(gatheringId: string, id: string | null, fd: FormData): Promise<Result> {
  const { supabase } = await hosts()
  if (!uuid.safeParse(gatheringId).success || (id && !uuid.safeParse(id).success)) return { error: 'Invalid item' }
  const p = parse(taskShape, fd)
  if (!p.success) return firstIssue(p.error)
  if (p.data.list === 'staff' && !p.data.due_on) return { error: 'Pick a day, so it shows on the housekeeping page' }
  const { error } = id
    ? await supabase.from('gathering_tasks').update(p.data).eq('id', id).eq('gathering_id', gatheringId)
    : await supabase.from('gathering_tasks').insert({ ...p.data, gathering_id: gatheringId })
  return error ? fail(error) : done()
}

/** Anyone approved can tick; RLS limits cleaners to staff tasks. */
export async function tickTask(id: string, isDone: boolean): Promise<Result> {
  const profile = await requireRole(APPROVED_ROLES)
  if (!uuid.safeParse(id).success) return { error: 'Invalid item' }
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('gathering_tasks')
    .update(isDone ? { done_at: new Date().toISOString(), done_by: profile.id } : { done_at: null, done_by: null })
    .eq('id', id)
    .select('id')
  if (error) return fail(error)
  if (!data?.length) return { error: 'You can’t change that item' }
  return done()
}

export async function deleteTask(id: string): Promise<Result> {
  const { supabase } = await hosts()
  if (!uuid.safeParse(id).success) return { error: 'Invalid item' }
  const { error } = await supabase.from('gathering_tasks').delete().eq('id', id)
  return error ? fail(error) : done()
}

// ─── Tableware ──────────────────────────────────────────────────────────────

export async function saveTableware(id: string | null, fd: FormData): Promise<Result> {
  const { supabase } = await hosts()
  if (id && !uuid.safeParse(id).success) return { error: 'Invalid item' }
  const p = parse({ name: required('Name', 120), category: text(60), quantity: optInt(100000), location: text(120), notes: text(500) }, fd)
  if (!p.success) return firstIssue(p.error)
  const row = { ...p.data, quantity: p.data.quantity ?? 0 }
  const { error } = id ? await supabase.from('tableware').update(row).eq('id', id) : await supabase.from('tableware').insert(row)
  return error ? fail(error) : done()
}

export async function deleteTableware(id: string): Promise<Result> {
  const { supabase } = await hosts()
  if (!uuid.safeParse(id).success) return { error: 'Invalid item' }
  const { error } = await supabase.from('tableware').delete().eq('id', id)
  return error ? fail(error) : done()
}

// ─── Recipes ────────────────────────────────────────────────────────────────

export async function saveRecipe(id: string | null, fd: FormData): Promise<Result> {
  const { supabase } = await hosts()
  if (id && !uuid.safeParse(id).success) return { error: 'Invalid recipe' }
  const p = parse(
    {
      title: required('Title', 160),
      category: text(60),
      serves: optInt(500),
      diet_notes: text(200),
      ingredients: z.string().trim().max(6000),
      method: z.string().trim().max(12000),
      timeline: z.string().max(6000),
    },
    fd,
  )
  if (!p.success) return firstIssue(p.error)
  const { steps, bad } = parseTimeline(p.data.timeline)
  if (bad.length) return { error: `Timeline lines need minutes first, like “90 | Potatoes in”. Check: ${bad[0].slice(0, 60)}` }
  const row = { ...p.data, serves: p.data.serves || null, timeline: steps }
  const res = id
    ? await supabase.from('recipes').update(row).eq('id', id).select('id').single()
    : await supabase.from('recipes').insert(row).select('id').single()
  return res.error ? fail(res.error) : done(res.data.id)
}

export async function deleteRecipe(id: string): Promise<Result> {
  const { supabase } = await hosts()
  if (!uuid.safeParse(id).success) return { error: 'Invalid recipe' }
  const { error } = await supabase.from('recipes').delete().eq('id', id)
  return error ? fail(error) : done()
}
