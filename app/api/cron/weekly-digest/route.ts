import { timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { runStructured } from '@/lib/ai/client'
import { nextCollections, type BinEvent } from '@/lib/bin-collections'
import { annotatePlants, type Plant, type PlantWatering } from '@/lib/plants'
import { notify } from '@/lib/notify'

/**
 * Weekly house digest, run by Vercel Cron (vercel.json, Mondays 07:13 UTC).
 * Protected by `Authorization: Bearer ${CRON_SECRET}` — Vercel sends that
 * header automatically when CRON_SECRET is set on the project.
 *
 * Gathers the week ahead (arrivals/departures, bins) and loose ends
 * (overdue tasks/plants, open issues, last week's spend), asks Claude for a
 * short briefing, and sends it to admin + family via lib/notify. If AI is
 * off or fails, a plain-text digest is sent instead.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const DigestSchema = z.object({
  title: z.string().describe('Notification title, under 60 characters'),
  body: z.string().describe('Briefing, plain text, under 900 characters, short lines'),
})

const SYSTEM = `You write a short Monday-morning briefing for a family about their shared house.
Plain text, British English, short lines, no markdown headings. Lead with what needs action this week. Under 900 characters. Do not invent anything not in the facts.`

function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const got = Buffer.from(req.headers.get('authorization') ?? '')
  const want = Buffer.from(`Bearer ${secret}`)
  return got.length === want.length && timingSafeEqual(got, want)
}

export async function GET(req: Request) {
  if (!authorised(req)) return new Response('Unauthorized', { status: 401 })

  const admin = createAdminClient()
  const today = londonToday()
  const weekEnd = addDays(today, 7)
  const weekAgo = addDays(today, -7)

  const [arrivalsRes, departuresRes, overdueRes, issuesRes, plantsRes, wateringsRes, binsRes, spendRes, flagRes] =
    await Promise.all([
      admin
        .from('booking_requests')
        .select('check_in, check_out, adults, children, requester:profiles!booking_requests_requested_by_fkey(full_name)')
        .eq('status', 'approved')
        .gte('check_in', today)
        .lt('check_in', weekEnd)
        .order('check_in'),
      admin
        .from('booking_requests')
        .select('check_out, requester:profiles!booking_requests_requested_by_fkey(full_name)')
        .eq('status', 'approved')
        .gte('check_out', today)
        .lt('check_out', weekEnd)
        .order('check_out'),
      admin.from('cleaner_tasks_today').select('name, room_name, days_overdue').eq('status', 'overdue'),
      admin.from('issues').select('description, created_at').eq('status', 'open').order('created_at'),
      admin.from('plants').select('id, name, location, frequency_days, notes, position'),
      admin
        .from('plant_waterings')
        .select('id, plant_id, watered_by, watered_at, watered_at_date')
        .gte('watered_at_date', addDays(today, -60)),
      admin.from('bin_calendar_cache').select('events').eq('id', 'singleton').maybeSingle(),
      admin.from('expenses').select('category, amount_pence').gte('date', weekAgo).lt('date', today),
      admin.from('feature_flags').select('enabled').eq('name', 'ai_assist').maybeSingle(),
    ])

  type Requester = { full_name: string } | { full_name: string }[] | null
  const name = (r: { requester: Requester }) =>
    (Array.isArray(r.requester) ? r.requester[0] : r.requester)?.full_name ?? 'Guest'
  const arrivals = (arrivalsRes.data ?? []).map(
    (b) => `${name(b)} arrives ${b.check_in} (${b.adults} adults${b.children ? `, ${b.children} children` : ''}), leaves ${b.check_out}`,
  )
  const departures = (departuresRes.data ?? []).map((b) => `${name(b)} leaves ${b.check_out}`)
  const overdue = (overdueRes.data ?? []).map((t) => `${t.room_name ?? 'House'}: ${t.name} (${t.days_overdue}d overdue)`)
  const issues = (issuesRes.data ?? []).map((i) => String(i.description).slice(0, 100))
  const plants = annotatePlants((plantsRes.data as Plant[]) ?? [], (wateringsRes.data as PlantWatering[]) ?? [], today)
    .filter((p) => p.status === 'overdue')
    .map((p) => p.name)
  const binEvents = (binsRes.data as { events?: BinEvent[] } | null)?.events
  const bins = Array.isArray(binEvents)
    ? nextCollections(binEvents, 10, today)
        .filter((g) => g.date < weekEnd)
        .map((g) => `${g.date}: ${g.services.join(', ')}`)
    : []
  const spend = new Map<string, number>()
  for (const e of (spendRes.data as { category: string; amount_pence: number }[] | null) ?? []) {
    spend.set(e.category, (spend.get(e.category) ?? 0) + Number(e.amount_pence))
  }
  const spendLines = [...spend.entries()].map(([c, p]) => `${c.replace(/_/g, ' ')}: £${(p / 100).toFixed(2)}`)

  const section = (title: string, lines: string[], max = 8) =>
    lines.length ? `${title}:\n${lines.slice(0, max).map((l) => `- ${l}`).join('\n')}${lines.length > max ? `\n- …and ${lines.length - max} more` : ''}` : null

  const facts = [
    `Week of ${today}`,
    section('Arrivals', arrivals),
    section('Departures', departures),
    section('Bin collections', bins),
    section('Overdue cleaning tasks', overdue),
    section('Plants overdue for water', plants),
    section(`Open issues (${issues.length})`, issues, 5),
    section("Last week's spend", spendLines),
  ]
    .filter(Boolean)
    .join('\n\n')

  let title = 'This week at the house'
  let body = facts.split('\n').slice(1).join('\n').slice(0, 1200) || 'A quiet week — nothing scheduled.'
  let usedAi = false

  const aiOn = !!process.env.ANTHROPIC_API_KEY && (flagRes.data as { enabled?: boolean } | null)?.enabled !== false
  if (aiOn) {
    const res = await runStructured({
      feature: 'weekly_digest',
      userId: null,
      schema: DigestSchema,
      system: SYSTEM,
      content: facts,
      effort: 'low',
      maxTokens: 2048,
      skipRateLimit: true,
    })
    if (res.ok) {
      title = res.data.title.slice(0, 80)
      body = res.data.body.slice(0, 1200)
      usedAi = true
    }
  }

  await notify({ roles: ['admin', 'family'], kind: 'digest', title, body, url: '/dashboard' })
  return Response.json({ ok: true, ai: usedAi })
}

function londonToday(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' })
}

function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
