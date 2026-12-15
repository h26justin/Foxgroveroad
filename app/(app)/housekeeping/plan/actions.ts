'use server'

import { z } from 'zod'
import { requireRole } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { AI_PLANNER_MODEL, aiEnabled, runStructured } from '@/lib/ai/client'
import { todayISO } from '@/lib/dates'

const PlanSchema = z.object({
  summary: z.string().describe('Two or three sentences on the fortnight: busiest days, key turnovers'),
  days: z.array(
    z.object({
      date: z.string().describe('YYYY-MM-DD'),
      tasks: z.array(
        z.object({
          room: z.string(),
          task: z.string(),
          est_minutes: z.number().int(),
          reason: z.string().describe('Why on this day, e.g. "guests arrive 14 Dec" or "due every 7 days, last done 2 Dec"'),
        }),
      ),
    }),
  ),
  warnings: z.array(z.string()).describe('Clashes, same-day turnovers, days over capacity, overdue work'),
})

export type TurnoverPlan = z.infer<typeof PlanSchema>

const SYSTEM = `You plan housekeeping for a family house that hosts relatives. You get the next 14 days of guest check-ins/check-outs per room, the task templates per room, when each was last done, and how many hours each cleaner has logged recently (a proxy for their usual capacity).

Task kinds:
- turnover: do after guests check out and before the next guests check in (on the check-out day if there's a same-day arrival).
- recurring: due every frequency_days since it was last done; spread across quieter days.
- occupied_only: only while the room is occupied, at its frequency.

Produce a realistic day-by-day plan for the 14 days. Keep each day within typical cleaner capacity (use the logged hours; assume about 3 hours a day if there's no data). Only include days that have tasks. Use the room and task names exactly as given. Flag in warnings: same-day turnovers, days that exceed capacity, overdue tasks, rooms booked with no turnover template. Be concrete; no filler.`

export async function generateTurnoverPlan(): Promise<{ ok: true; plan: TurnoverPlan } | { ok: false; error: string }> {
  const me = await requireRole(['admin', 'cleaner'])
  if (!(await aiEnabled())) return { ok: false, error: 'AI planning is turned off.' }

  const today = todayISO()
  const end = addDays(today, 14)
  const monthAgo = addDays(today, -28)
  const yearAgo = addDays(today, -365)
  const supabase = await createClient()

  const [bookingsRes, templatesRes, completionsRes, hoursRes, cleanersRes, shiftsRes] = await Promise.all([
    supabase
      .from('bookings')
      .select('check_in, check_out, guest_name, beds:beds!bookings_bed_id_fkey(name, rooms:rooms!beds_room_id_fkey(name))')
      .eq('status', 'approved')
      .lte('check_in', end)
      .gte('check_out', today)
      .order('check_in'),
    supabase
      .from('task_templates')
      .select('id, name, task_kind, frequency_days, estimated_minutes, notes, rooms:rooms!task_templates_room_id_fkey(name)')
      .eq('active', true),
    supabase
      .from('task_completions')
      .select('task_template_id, completed_at_date')
      .gte('completed_at_date', yearAgo)
      .order('completed_at_date', { ascending: false }),
    supabase.from('cleaner_hour_logs').select('cleaner_id, date, hours').gte('date', monthAgo),
    supabase.from('cleaners').select('id, name').eq('is_active', true),
    // cleaner_shifts.cleaner_id references profiles(id), not cleaners(id),
    // so the name comes from the embedded profile.
    supabase
      .from('cleaner_shifts')
      .select('shift_date, start_time, end_time, profiles:profiles!cleaner_shifts_cleaner_id_fkey(full_name)')
      .gte('shift_date', today)
      .lte('shift_date', end),
  ])

  if (templatesRes.error) return { ok: false, error: 'Could not load task templates.' }

  const lastDone = new Map<string, string>()
  for (const c of (completionsRes.data as { task_template_id: string; completed_at_date: string }[] | null) ?? []) {
    if (!lastDone.has(c.task_template_id)) lastDone.set(c.task_template_id, c.completed_at_date)
  }
  const cleanerName = new Map(((cleanersRes.data as { id: string; name: string }[] | null) ?? []).map((c) => [c.id, c.name]))

  const stays = (bookingsRes.data ?? []).map((b) => {
    const bed = one(b.beds)
    const room = one(bed?.rooms)?.name ?? 'Unknown room'
    return `- ${room} (${bed?.name ?? 'bed'}): ${b.guest_name}, in ${b.check_in}, out ${b.check_out}`
  })

  const templates = (templatesRes.data ?? []).map((t) => {
    const room = one(t.rooms)?.name ?? 'Whole house'
    return `- [${t.task_kind}] ${room} — ${t.name}; ~${t.estimated_minutes ?? 15} min${
      t.frequency_days ? `; every ${t.frequency_days} days` : ''
    }; last done ${lastDone.get(t.id) ?? 'never'}${t.notes ? `; notes: ${String(t.notes).slice(0, 150)}` : ''}`
  })

  const hoursByCleaner = new Map<string, { total: number; days: Set<string> }>()
  for (const h of (hoursRes.data as { cleaner_id: string; date: string; hours: number }[] | null) ?? []) {
    const e = hoursByCleaner.get(h.cleaner_id) ?? { total: 0, days: new Set<string>() }
    e.total += Number(h.hours) || 0
    e.days.add(h.date)
    hoursByCleaner.set(h.cleaner_id, e)
  }
  const hours = [...hoursByCleaner.entries()].map(
    ([id, e]) => `- ${cleanerName.get(id) ?? 'Cleaner'}: ${e.total.toFixed(1)} h over ${e.days.size} days in the last 4 weeks`,
  )
  const shifts = (shiftsRes.data ?? []).map(
    (s) => `- ${one(s.profiles)?.full_name ?? 'Cleaner'}: ${s.shift_date}${s.start_time ? ` ${s.start_time}-${s.end_time ?? ''}` : ''}`,
  )

  const input = [
    `Today: ${today}. Plan ${today} to ${addDays(today, 13)}.`,
    `## Guest stays\n${stays.join('\n') || '(none)'}`,
    `## Task templates\n${templates.join('\n') || '(none)'}`,
    `## Cleaner hours logged\n${hours.join('\n') || '(no logs)'}`,
    shifts.length ? `## Scheduled cleaner shifts\n${shifts.join('\n')}` : null,
  ]
    .filter(Boolean)
    .join('\n\n')

  const res = await runStructured({
    feature: 'turnover_planner',
    userId: me.id,
    model: AI_PLANNER_MODEL,
    schema: PlanSchema,
    system: SYSTEM,
    content: input,
    effort: 'high',
    maxTokens: 32000,
    stream: true,
  })
  if (!res.ok) return { ok: false, error: res.reason === 'disabled' ? 'AI planning is turned off.' : res.reason }

  const plan = res.data
  plan.days = plan.days
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.date) && d.tasks.length > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
  return { ok: true, plan }
}

/** PostgREST embeds may type as object or array; take the first. */
function one<T>(x: T | T[] | null | undefined): T | null {
  return (Array.isArray(x) ? x[0] : x) ?? null
}

function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
