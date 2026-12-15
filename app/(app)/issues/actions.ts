'use server'

import { after } from 'next/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireRole, APPROVED_ROLES } from '@/lib/auth'
import { notifyAfter } from '@/lib/notify'
import { aiEnabled } from '@/lib/ai/client'
import { triageIssue } from '@/lib/ai/issue-triage'
import { isMissingSchemaError, ISSUE_PRIORITIES } from '@/lib/types/new-tables'

type Result = { ok?: true; error?: string }

const uuid = z.string().uuid()
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null))
const optionalDate = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Invalid date')
const optionalUuid = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || uuid.safeParse(v).success, 'Invalid person')

const CreateSchema = z.object({
  description: z.string().trim().min(1, 'Please describe the issue').max(2000, 'Description is too long (max 2000 chars)'),
  room_id: uuid,
  priority: z.enum(ISSUE_PRIORITIES as [string, ...string[]]).optional(),
  category: optionalText(60),
  has_photo: z.string().optional(),
})

function revalidateIssues(roomId?: string | null) {
  revalidatePath('/issues')
  revalidatePath('/housekeeping')
  if (roomId) revalidatePath(`/admin/rooms/${roomId}`)
}

/**
 * Create a new issue. Any approved user (admin, cleaner, family) may
 * report. Returns { ok, issue_id } so the caller can chain a photo upload.
 *
 * Form fields: description, room_id, priority?, category?, has_photo?
 * When has_photo is set the client calls requestIssueTriage() after the
 * upload so the AI can look at the photo too.
 */
export async function createIssue(
  formData: FormData
): Promise<{ ok?: true; issue_id?: string; error?: string }> {
  const profile = await requireRole(APPROVED_ROLES)
  const parsed = CreateSchema.safeParse({
    description: formData.get('description') ?? '',
    room_id: formData.get('room_id') ?? '',
    priority: (formData.get('priority') as string | null) || undefined,
    category: (formData.get('category') as string | null) ?? undefined,
    has_photo: (formData.get('has_photo') as string | null) ?? undefined,
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid issue' }
  const input = parsed.data
  const supabase = await createClient()

  const base = {
    created_by: profile.id,
    room_id: input.room_id,
    description: input.description,
    status: 'open',
  }
  const extras: Record<string, unknown> = {}
  if (input.priority) extras.priority = input.priority
  if (input.category) extras.category = input.category

  let res = await supabase.from('issues').insert({ ...base, ...extras }).select('id').single()
  if (res.error && Object.keys(extras).length > 0 && isMissingSchemaError(res.error)) {
    res = await supabase.from('issues').insert(base).select('id').single()
  }
  if (res.error || !res.data) return { error: res.error?.message ?? 'Failed to create issue' }
  const issueId = res.data.id as string

  const { data: room } = await supabase.from('rooms').select('name').eq('id', input.room_id).maybeSingle()
  const roomName = (room?.name as string | undefined) ?? 'a room'

  notifyAfter({
    roles: ['admin'],
    kind: 'issue',
    title: `New issue in ${roomName}`,
    body: `${profile.full_name}: ${input.description.slice(0, 200)}`,
    url: '/issues',
    excludeUserId: profile.id,
  })

  if (!input.has_photo) scheduleTriage(issueId, !input.priority)

  revalidateIssues(input.room_id)
  return { ok: true, issue_id: issueId }
}

/**
 * Ask the AI to triage an issue (after a photo upload). Only the reporter
 * or an admin may ask. Runs after the response; never blocks the UI.
 */
export async function requestIssueTriage(issueId: string, overwritePriority = true): Promise<Result> {
  const profile = await requireRole(APPROVED_ROLES)
  if (!uuid.safeParse(issueId).success) return { error: 'Invalid issue' }
  const supabase = await createClient()
  const { data } = await supabase.from('issues').select('id, created_by').eq('id', issueId).maybeSingle()
  if (!data) return { error: 'Issue not found' }
  if (profile.role !== 'admin' && data.created_by !== profile.id) return { error: 'Not allowed' }
  scheduleTriage(issueId, overwritePriority)
  return { ok: true }
}

function scheduleTriage(issueId: string, overwritePriority: boolean) {
  after(async () => {
    try {
      if (!(await aiEnabled())) return
      // Service role: family/cleaner reporters can't update issues under
      // RLS, and the caller has already been authorised above.
      const admin = createAdminClient()
      const { data: issue } = await admin
        .from('issues')
        .select('id, description, rooms:rooms!issues_room_id_fkey(name)')
        .eq('id', issueId)
        .maybeSingle()
      if (!issue) return
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const roomName = (issue as any).rooms?.name as string | undefined

      let image: { data: Buffer; mimeType: string } | undefined
      const { data: photo } = await admin
        .from('attachments')
        .select('storage_path, mime_type')
        .eq('kind', 'issue')
        .eq('entity_id', issueId)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle()
      if (photo && /^image\/(jpeg|png|webp|gif)$/.test(photo.mime_type as string)) {
        const { data: blob } = await admin.storage.from('attachments').download(photo.storage_path as string)
        if (blob) image = { data: Buffer.from(await blob.arrayBuffer()), mimeType: photo.mime_type as string }
      }

      const result = await triageIssue({ description: issue.description as string, roomName, image })
      if (!result.ok) return
      const update: Record<string, unknown> = {
        category: result.category,
        ai_summary: result.trade ? `${result.summary} (Trade: ${result.trade})` : result.summary,
      }
      if (overwritePriority) update.priority = result.priority
      const { error } = await admin.from('issues').update(update).eq('id', issueId)
      if (error && !isMissingSchemaError(error)) console.warn('[issues] triage update failed:', error.message)
      if (!error && (result.priority === 'urgent' || result.priority === 'high') && overwritePriority) {
        notifyAfter({
          roles: ['admin'],
          kind: 'issue',
          title: `AI flagged an issue as ${result.priority}`,
          body: result.summary,
          url: '/issues',
        })
      }
    } catch (err) {
      console.warn('[issues] triage failed:', err)
    }
  })
}

const MetaSchema = z.object({
  priority: z.enum(ISSUE_PRIORITIES as [string, ...string[]]),
  assigned_to: optionalUuid,
  due_date: optionalDate,
  category: optionalText(60),
})

/** Admin: set priority / assignee / due date / category. */
export async function updateIssueMeta(
  issueId: string,
  input: { priority: string; assigned_to?: string; due_date?: string; category?: string }
): Promise<Result> {
  const profile = await requireRole(['admin'])
  if (!uuid.safeParse(issueId).success) return { error: 'Invalid issue' }
  const parsed = MetaSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid input' }
  const supabase = await createClient()

  const { data: before } = await supabase
    .from('issues')
    .select('assigned_to, description, room_id')
    .eq('id', issueId)
    .maybeSingle()

  const { error } = await supabase.from('issues').update(parsed.data).eq('id', issueId)
  if (error) {
    if (isMissingSchemaError(error)) return { error: 'Run db/11_improvements.sql to enable priorities and assignees.' }
    return { error: error.message }
  }

  const newAssignee = parsed.data.assigned_to
  if (newAssignee && newAssignee !== before?.assigned_to) {
    notifyAfter({
      userIds: [newAssignee],
      kind: 'issue',
      title: 'An issue was assigned to you',
      body: String(before?.description ?? '').slice(0, 200),
      url: '/issues',
      excludeUserId: profile.id,
    })
  }

  revalidateIssues(before?.room_id as string | null | undefined)
  return { ok: true }
}

/** Mark an issue as resolved. Admin-only (RLS enforces too). */
export async function resolveIssue(issueId: string, resolutionNote?: string): Promise<Result> {
  const profile = await requireRole(['admin'])
  if (!uuid.safeParse(issueId).success) return { error: 'Missing issue id' }
  const note = z.string().trim().max(2000).optional().safeParse(resolutionNote)
  if (!note.success) return { error: 'Note is too long' }
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('issues')
    .update({
      status: 'resolved',
      resolved_at: new Date().toISOString(),
      resolved_by: profile.id,
      resolution_note: note.data || null,
    })
    .eq('id', issueId)
    .eq('status', 'open') // idempotency — only resolve open issues
    .select('created_by, description, room_id')

  if (error) return { error: error.message }
  const row = data?.[0]
  if (row?.created_by) {
    notifyAfter({
      userIds: [row.created_by as string],
      kind: 'issue',
      title: 'Your issue was resolved',
      body: String(row.description).slice(0, 200) + (note.data ? ` — ${note.data}` : ''),
      url: '/issues?filter=resolved',
      excludeUserId: profile.id,
    })
  }

  revalidateIssues(row?.room_id as string | null | undefined)
  return { ok: true }
}

/** Reopen a previously-resolved issue. Admin-only. */
export async function reopenIssue(issueId: string): Promise<Result> {
  await requireRole(['admin'])
  if (!uuid.safeParse(issueId).success) return { error: 'Missing issue id' }
  const supabase = await createClient()

  const { error } = await supabase
    .from('issues')
    .update({ status: 'open', resolved_at: null, resolved_by: null, resolution_note: null })
    .eq('id', issueId)
    .eq('status', 'resolved')

  if (error) return { error: error.message }
  revalidateIssues()
  return { ok: true }
}

/**
 * Permanently delete an issue. Admin-only. Generally resolveIssue is
 * preferable for the audit trail.
 */
export async function deleteIssue(issueId: string): Promise<Result> {
  await requireRole(['admin'])
  if (!uuid.safeParse(issueId).success) return { error: 'Missing issue id' }
  const supabase = await createClient()
  const { error } = await supabase.from('issues').delete().eq('id', issueId)
  if (error) return { error: error.message }
  revalidateIssues()
  return { ok: true }
}

/**
 * Edit an issue's description (typo fixes). Admin, or the reporter while
 * still open. RLS enforces this strictly.
 */
export async function editIssueDescription(issueId: string, description: string): Promise<Result> {
  await requireRole(APPROVED_ROLES)
  if (!uuid.safeParse(issueId).success) return { error: 'Missing issue id' }
  const parsed = z.string().trim().min(1, 'Description cannot be empty').max(2000, 'Description is too long').safeParse(description)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid description' }
  const supabase = await createClient()
  const { error } = await supabase.from('issues').update({ description: parsed.data }).eq('id', issueId)
  if (error) return { error: error.message }
  revalidateIssues()
  return { ok: true }
}
