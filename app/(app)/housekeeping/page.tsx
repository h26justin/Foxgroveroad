import { requireProfile } from '@/lib/auth'
import { addDaysISO, diffDaysISO } from '@/lib/dates'
import { getFeatureFlags } from '@/lib/feature-flags'
import { getAllRoomStatuses } from '@/lib/room-status'
import { annotatePlants } from '@/lib/plants'
import {
  getCleanerForProfile,
  recentSelfLogsForCleaner,
  mondayOfWeek,
} from '@/lib/cleaner-self-log'
import { getBinCacheWithBackgroundRefresh, reminderForToday } from '@/lib/bin-collections'
import { aiEnabled } from '@/lib/ai/client'
import { listAttachmentsForEntities } from '@/lib/attachments'
import { improvementsSchemaApplied } from '@/lib/schema-status'
import { createTypedClient } from '@/lib/typed-supabase'
import type { OneshotTask } from '../oneshots/OneshotList'
import BinReminderBanner from './BinReminderBanner'
import HousekeepingClient from './HousekeepingClient'
import LogHoursWidget from './LogHoursWidget'
import type { Completion, DueTask, PrearrivalInfo } from './types'

// 30s soft cache. Actions that mutate data call revalidatePath('/housekeeping')
// so any tick/edit by *this* user busts the cache immediately. The 30s ceiling
// just means a tick from another device may take up to 30s to appear.
export const revalidate = 30

export default async function HousekeepingPage({
  searchParams,
}: {
  searchParams: Promise<{ room?: string; error?: string }>
}) {
  const [profile, sp, supabase] = await Promise.all([
    requireProfile(),
    searchParams,
    createTypedClient(),
  ])

  const today = new Date().toISOString().split('T')[0]
  const fiveDaysOut = addDaysISO(today, 5) // pre-arrival prep window
  const isStaff = profile.role === 'admin' || profile.role === 'cleaner'

  // ── Stage 1: everything that only needs the profile, in parallel. ──
  const [
    dueRowsRes,
    completionsRes,
    roomsRes,
    roomOrderRes,
    openIssuesRes,
    upcomingBookingsRes,
    prearrivalTemplatesRes,
    allCompletionsRes,
    plantsRes,
    plantWateringsRes,
    roomStatusesMap,
    oneshotRes,
    flags,
    binCache,
    cleaner,
    photosSchemaApplied,
    planEnabled,
  ] = await Promise.all([
    supabase
      .from('cleaner_tasks_today')
      .select(
        'id, name, notes, frequency_days, is_turnaround, task_kind, room_id, room_name, floor, room_type, last_completed_date, room_state, status, days_overdue',
      )
      .in('status', ['overdue', 'due'])
      .order('days_overdue', { ascending: false })
      .order('name', { ascending: true }),
    supabase
      .from('task_completions')
      .select(
        'id, completed_at, completed_by, task_template_id, task_templates!inner(id, name, room_id, task_kind, rooms!inner(id, name))',
      )
      .eq('completed_at_date', today)
      .order('completed_at', { ascending: false }),
    supabase.from('rooms').select('id, name, floor, room_type').order('floor', { ascending: false }).order('name'),
    supabase.from('user_room_order').select('room_id, position').eq('user_id', profile.id).order('position'),
    supabase.from('issues').select('id, room_id').eq('status', 'open'),
    supabase
      .from('bookings')
      .select(
        'id, check_in, check_out, request_id, guest_name, beds:beds!bookings_bed_id_fkey(room_id), profiles:profiles!bookings_requested_by_fkey(full_name)',
      )
      .eq('status', 'approved')
      .gte('check_in', today)
      .lte('check_in', fiveDaysOut)
      .order('check_in'),
    supabase.from('prearrival_templates').select('id, room_id, name, position').order('position'),
    // Defensive override: the view's last_completed_date has been seen to
    // lag, so read the last year of completions and take the max per task.
    supabase
      .from('task_completions')
      .select('task_template_id, completed_at_date')
      .gte('completed_at_date', addDaysISO(today, -365))
      .order('completed_at_date', { ascending: false }),
    // v34: plants + 60 days of waterings (enough for monthly plants)
    supabase.from('plants').select('id, name, location, frequency_days, notes, position').order('position'),
    supabase
      .from('plant_waterings')
      .select('id, plant_id, watered_by, watered_at, watered_at_date')
      .gte('watered_at_date', addDaysISO(today, -60))
      .order('watered_at', { ascending: false }),
    getAllRoomStatuses(supabase, today),
    // v23: pending one-shot tasks (staff only; also feature-flagged below)
    isStaff
      ? supabase
          .from('oneshot_tasks')
          .select(
            'id, description, priority, room_id, created_at, rooms:rooms!oneshot_tasks_room_id_fkey(name), creator:profiles!oneshot_tasks_created_by_fkey(full_name)',
          )
          .eq('status', 'pending')
          .order('priority', { ascending: false }) // 'urgent' > 'normal'
          .order('created_at', { ascending: false })
      : null,
    getFeatureFlags(),
    // v42: bin reminder reads the cache instantly; refresh runs after().
    getBinCacheWithBackgroundRefresh(),
    // v41: self-log widget for profiles linked to a cleaner record
    getCleanerForProfile(profile.id),
    isStaff ? improvementsSchemaApplied() : false,
    isStaff ? aiEnabled() : false,
  ])

  const oneshotTasksEnabled = flags['oneshot_tasks'] !== false
  const oneshots = oneshotTasksEnabled ? oneshotRes?.data ?? [] : []
  const completionRows = (completionsRes.data ?? []) as Completion[]
  const completionPhotosEnabled = isStaff && photosSchemaApplied

  const upcomingBookings = upcomingBookingsRes.data ?? []
  const upcomingRequestIds = Array.from(
    new Set(upcomingBookings.map((b) => b.request_id).filter((id): id is string => !!id)),
  )
  const turnoverCompletionIds = completionRows
    .filter((c) => c.task_templates?.task_kind === 'turnover')
    .map((c) => c.id)

  // ── Stage 2: lookups that depend on stage-1 ids, in parallel. ──
  const [checksRes, oneshotPhotos, cleanerLogs, completionPhotoMap] = await Promise.all([
    upcomingRequestIds.length > 0
      ? supabase
          .from('prearrival_checks')
          .select('id, booking_request_id, template_id, room_id')
          .in('booking_request_id', upcomingRequestIds)
      : null,
    listAttachmentsForEntities('oneshot_task', oneshots.map((o) => o.id)),
    cleaner ? recentSelfLogsForCleaner(cleaner.id, 14) : [],
    completionPhotosEnabled
      ? listAttachmentsForEntities('task_completion', turnoverCompletionIds)
      : new Map<string, { id: string; signed_url: string }[]>(),
  ])

  // Most recent completion date per task template.
  const lastCompletedByTemplate = new Map<string, string>()
  for (const c of allCompletionsRes.data ?? []) {
    if (!c.task_template_id || !c.completed_at_date) continue
    const existing = lastCompletedByTemplate.get(c.task_template_id)
    if (!existing || c.completed_at_date > existing) {
      lastCompletedByTemplate.set(c.task_template_id, c.completed_at_date)
    }
  }

  // Override the view: drop tasks completed within their frequency, and
  // recompute days_overdue from the real last completion.
  const dueRows: DueTask[] = []
  for (const row of dueRowsRes.data ?? []) {
    if (!row.id || !row.room_id) continue
    const t = row as DueTask
    const real = lastCompletedByTemplate.get(t.id)
    if (!real) {
      dueRows.push(t)
      continue
    }
    const daysSince = diffDaysISO(real, today)
    const freq = t.frequency_days ?? 0
    if (freq > 0 && daysSince < freq) continue
    dueRows.push({
      ...t,
      last_completed_date: real,
      days_overdue: freq > 0 ? Math.max(0, daysSince - freq) : daysSince,
    })
  }

  const openIssuesCount: Record<string, number> = {}
  for (const i of openIssuesRes.data ?? []) {
    if (i.room_id) openIssuesCount[i.room_id] = (openIssuesCount[i.room_id] ?? 0) + 1
  }

  const oneshotTasks: OneshotTask[] = oneshots.map((o) => ({
    id: o.id,
    description: o.description,
    priority: o.priority === 'urgent' ? 'urgent' : 'normal',
    room_id: o.room_id,
    room_name: o.rooms?.name ?? null,
    created_at: o.created_at,
    created_by_name: o.creator?.full_name ?? 'Admin',
    photos: oneshotPhotos.get(o.id) ?? [],
  }))

  // Soonest upcoming arrival per room (earliest check-in wins).
  const soonestPerRoom = new Map<string, (typeof upcomingBookings)[number] & { request_id: string }>()
  for (const b of upcomingBookings) {
    const roomId = b.beds?.room_id
    if (!roomId || !b.request_id) continue
    const existing = soonestPerRoom.get(roomId)
    if (!existing || b.check_in < existing.check_in) {
      soonestPerRoom.set(roomId, { ...b, request_id: b.request_id })
    }
  }

  const checks = checksRes?.data ?? []
  const allTemplates = prearrivalTemplatesRes.data ?? []
  const prearrivalByRoom: Record<string, PrearrivalInfo> = {}
  for (const [roomId, b] of soonestPerRoom) {
    const templates = allTemplates
      .filter((t) => t.room_id === roomId)
      .map((t) => ({ id: t.id, name: t.name, position: t.position }))
    if (templates.length === 0) continue // no checklist for this room
    prearrivalByRoom[roomId] = {
      request_id: b.request_id,
      check_in: b.check_in,
      check_out: b.check_out,
      guest_label: b.guest_name ?? b.profiles?.full_name ?? 'a guest',
      templates,
      checkedTemplateIds: checks
        .filter((c) => c.booking_request_id === b.request_id && c.room_id === roomId)
        .map((c) => c.template_id),
    }
  }

  const annotatedPlants = annotatePlants(plantsRes.data ?? [], plantWateringsRes.data ?? [], today)
  const binReminder = reminderForToday(binCache.events, today)

  const monday = mondayOfWeek(today)
  const weekTotal = cleanerLogs.filter((l) => l.date >= monday).reduce((acc, l) => acc + l.hours, 0)

  const completionPhotos: Record<string, { id: string; url: string }[]> = {}
  for (const [id, list] of completionPhotoMap) {
    completionPhotos[id] = list.map((a) => ({ id: a.id, url: a.signed_url }))
  }

  return (
    <>
      {binReminder && <BinReminderBanner reminder={binReminder} />}
      {cleaner && (
        <LogHoursWidget
          cleanerName={cleaner.name}
          recentLogs={cleanerLogs}
          weekTotal={weekTotal}
          today={today}
        />
      )}
      <HousekeepingClient
        dueTasks={dueRows}
        completions={completionRows}
        rooms={(roomsRes.data ?? []).map((r) => ({ ...r, floor: r.floor ?? 0 }))}
        roomOrder={roomOrderRes.data ?? []}
        openIssuesCount={openIssuesCount}
        prearrivalByRoom={prearrivalByRoom}
        oneshotTasks={oneshotTasks}
        oneshotTasksEnabled={oneshotTasksEnabled}
        profile={profile}
        activeRoomId={sp.room ?? null}
        errorMessage={sp.error ?? null}
        plants={annotatedPlants}
        roomStatuses={Object.fromEntries(roomStatusesMap)}
        completionPhotos={completionPhotos}
        completionPhotosEnabled={completionPhotosEnabled}
        showPlanLink={isStaff && planEnabled}
      />
    </>
  )
}
