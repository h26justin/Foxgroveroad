import { requireRole, APPROVED_ROLES } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { listAttachmentsForEntities } from '@/lib/attachments'
import { isFeatureEnabled } from '@/lib/feature-flags'
import { isMissingSchemaError, ISSUE_PRIORITIES, type IssuePriority } from '@/lib/types/new-tables'
import { redirect } from 'next/navigation'
import SchemaHint from '../SchemaHint'
import IssuesClient, { type IssueView } from './IssuesClient'

// Soft cache. Mutations call revalidatePath('/issues') so a user's own
// actions show up immediately.
export const revalidate = 30

const BASE_COLS = `
  id, created_at, description, status,
  resolved_at, resolution_note,
  room_id, rooms:rooms!issues_room_id_fkey(id, name, floor),
  created_by, creator:profiles!issues_created_by_fkey(full_name),
  resolved_by, resolver:profiles!issues_resolved_by_fkey(full_name)`
const EXTRA_COLS = ', priority, assigned_to, due_date, category, ai_summary'

const PRIORITY_RANK: Record<IssuePriority, number> = { urgent: 0, high: 1, normal: 2, low: 3 }

export default async function IssuesPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; priority?: string; saved?: string; error?: string }>
}) {
  const [profile, sp, supabase] = await Promise.all([
    requireRole(APPROVED_ROLES),
    searchParams,
    createClient(),
  ])

  if (!(await isFeatureEnabled('issues'))) {
    redirect(profile.role === 'cleaner' ? '/housekeeping' : '/house')
  }

  const isAdmin = profile.role === 'admin'
  const isFamily = profile.role === 'family'
  const filter = sp.filter === 'resolved' ? 'resolved' : 'open'
  const priorityFilter = (ISSUE_PRIORITIES as string[]).includes(sp.priority ?? '')
    ? (sp.priority as IssuePriority)
    : null

  // Family members only see the issues they reported (RLS enforces too).
  const runList = (cols: string, withPriority: boolean) => {
    let q = supabase.from('issues').select(cols).eq('status', filter)
    if (isFamily) q = q.eq('created_by', profile.id)
    if (withPriority && priorityFilter) q = q.eq('priority', priorityFilter)
    return q.order('created_at', { ascending: false }).limit(300)
  }
  const countFor = (status: 'open' | 'resolved') => {
    let q = supabase.from('issues').select('id', { count: 'exact', head: true }).eq('status', status)
    if (isFamily) q = q.eq('created_by', profile.id)
    return q
  }

  let schemaReady = true
  let listRes = await runList(BASE_COLS + EXTRA_COLS, true)
  if (listRes.error && isMissingSchemaError(listRes.error)) {
    schemaReady = false
    listRes = await runList(BASE_COLS, false)
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = ((listRes.data as any[]) ?? [])

  const [photosMap, openCountRes, resolvedCountRes, roomsRes, peopleRes] = await Promise.all([
    listAttachmentsForEntities('issue', rows.map((r) => r.id)),
    countFor('open'),
    countFor('resolved'),
    supabase.from('rooms').select('id, name, floor').order('floor', { ascending: false }).order('name'),
    isAdmin || profile.role === 'cleaner'
      ? supabase
          .from('profiles')
          .select('id, full_name')
          .in('role', ['admin', 'cleaner'])
          .eq('is_deleted', false)
          .order('full_name')
      : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
  ])

  const people = ((peopleRes.data as { id: string; full_name: string }[] | null) ?? []).map((p) => ({
    id: p.id,
    full_name: p.full_name,
  }))
  const nameOf = new Map(people.map((p) => [p.id, p.full_name]))

  const issues: IssueView[] = rows
    .map((r) => ({
      id: r.id,
      created_at: r.created_at,
      description: r.description,
      status: r.status,
      resolved_at: r.resolved_at,
      resolution_note: r.resolution_note,
      room_id: r.room_id,
      room_name: r.rooms?.name ?? '(deleted room)',
      created_by: r.created_by,
      creator_name: r.creator?.full_name ?? 'Unknown',
      resolver_name: r.resolver?.full_name ?? null,
      priority: (r.priority ?? 'normal') as IssuePriority,
      assigned_to: r.assigned_to ?? null,
      assignee_name: r.assigned_to ? nameOf.get(r.assigned_to) ?? 'Someone' : null,
      due_date: r.due_date ?? null,
      category: r.category ?? null,
      ai_summary: r.ai_summary ?? null,
      photos: photosMap.get(r.id) ?? [],
    }))
    // Open issues: most urgent first, then newest.
    .sort((a, b) =>
      filter === 'open' ? PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] : 0,
    )

  return (
    <>
      <SchemaHint show={isAdmin && !schemaReady} feature="Issue priorities, assignees and due dates" />
      <IssuesClient
        profile={{ id: profile.id, full_name: profile.full_name, role: profile.role }}
        issues={issues}
        filter={filter}
        priorityFilter={priorityFilter}
        openCount={openCountRes.count ?? 0}
        resolvedCount={resolvedCountRes.count ?? 0}
        rooms={(roomsRes.data as { id: string; name: string; floor: number }[] | null) ?? []}
        people={people}
        schemaReady={schemaReady}
        todayISO={new Date().toISOString().slice(0, 10)}
        savedMessage={sp.saved ?? null}
        errorMessage={sp.error ?? null}
      />
    </>
  )
}
