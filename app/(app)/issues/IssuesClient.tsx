'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { CalendarClock, CircleCheck, Pencil, RotateCcw, Sparkles, TriangleAlert, UserRound } from 'lucide-react'
import AttachmentGallery from '../attachments/AttachmentGallery'
import ReportIssueButton from './ReportIssueButton'
import { resolveIssue, reopenIssue, updateIssueMeta } from './actions'
import type { AttachmentWithUrl } from '@/lib/attachments'
import { ISSUE_PRIORITIES, type IssuePriority } from '@/lib/types/new-tables'
import { Button, Dialog, EmptyState, Icon, PageHeader, useConfirm, useToast } from '@/components/ui'

type Profile = { id: string; full_name: string; role: string }

export type IssueView = {
  id: string
  created_at: string
  description: string
  status: 'open' | 'resolved'
  resolved_at: string | null
  resolution_note: string | null
  room_id: string | null
  room_name: string
  created_by: string | null
  creator_name: string
  resolver_name: string | null
  priority: IssuePriority
  assigned_to: string | null
  assignee_name: string | null
  due_date: string | null
  category: string | null
  ai_summary: string | null
  photos: AttachmentWithUrl[]
}

export const PRIORITY_LABEL: Record<IssuePriority, string> = {
  low: 'Low',
  normal: 'Normal',
  high: 'High',
  urgent: 'Urgent',
}
export const PRIORITY_PILL: Record<IssuePriority, string> = {
  low: 'fg-pill fg-pill-muted',
  normal: 'fg-pill fg-pill-blue',
  high: 'fg-pill fg-pill-amber',
  urgent: 'fg-pill fg-pill-red',
}

const CATEGORY_SUGGESTIONS = ['Plumbing', 'Electrical', 'Heating', 'Appliance', 'Furniture', 'Structural', 'Garden', 'Cleaning', 'Other']

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
function fmtDate(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export default function IssuesClient({
  profile,
  issues,
  filter,
  priorityFilter,
  openCount,
  resolvedCount,
  rooms,
  people,
  schemaReady,
  todayISO,
  savedMessage,
  errorMessage,
}: {
  profile: Profile
  issues: IssueView[]
  filter: 'open' | 'resolved'
  priorityFilter: IssuePriority | null
  openCount: number
  resolvedCount: number
  rooms: { id: string; name: string; floor: number }[]
  people: { id: string; full_name: string }[]
  schemaReady: boolean
  todayISO: string
  savedMessage: string | null
  errorMessage: string | null
}) {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const [, startTransition] = useTransition()
  const [busy, setBusy] = useState<string | null>(null)
  const [resolving, setResolving] = useState<IssueView | null>(null)
  const [resolveNote, setResolveNote] = useState('')
  const [editing, setEditing] = useState<IssueView | null>(null)

  const isAdmin = profile.role === 'admin'
  const isFamily = profile.role === 'family'

  const hrefFor = (next: { filter?: string; priority?: string | null }) => {
    const params = new URLSearchParams()
    const f = next.filter ?? filter
    if (f !== 'open') params.set('filter', f)
    const p = next.priority === undefined ? priorityFilter : next.priority
    if (p) params.set('priority', p)
    const qs = params.toString()
    return qs ? `/issues?${qs}` : '/issues'
  }

  async function handleResolve() {
    if (!resolving) return
    setBusy(resolving.id)
    const r = await resolveIssue(resolving.id, resolveNote)
    setBusy(null)
    if (r.error) {
      toast.error(r.error)
      return
    }
    setResolving(null)
    setResolveNote('')
    toast.success('Issue resolved')
    startTransition(() => router.refresh())
  }

  async function handleReopen(issue: IssueView) {
    const ok = await confirm({ title: 'Reopen this issue?', confirmLabel: 'Reopen' })
    if (!ok) return
    setBusy(issue.id)
    const r = await reopenIssue(issue.id)
    setBusy(null)
    if (r.error) {
      toast.error(r.error)
      return
    }
    toast.success('Issue reopened')
    startTransition(() => router.refresh())
  }

  return (
    <div>
      <PageHeader
        title="Issues"
        description={
          isFamily
            ? 'Things you have reported. We will let you know when they are fixed.'
            : filter === 'open'
              ? 'Things flagged that need attention'
              : 'Resolved issue history'
        }
        actions={
          <ReportIssueButton
            rooms={rooms}
            showPriority={schemaReady}
            buttonLabel="Report issue"
            variant="button"
          />
        }
      />

      {savedMessage && <div className="fg-msg-success mb-4">{savedMessage}</div>}
      {errorMessage && <div className="fg-msg-error mb-4">{errorMessage}</div>}

      {/* Filters */}
      <div className="flex gap-2 mb-3 flex-wrap" role="group" aria-label="Status">
        <Button href={hrefFor({ filter: 'open' })} variant={filter === 'open' ? 'gold' : 'ghost'} size="sm" aria-current={filter === 'open' ? 'page' : undefined}>
          Open ({openCount})
        </Button>
        <Button href={hrefFor({ filter: 'resolved' })} variant={filter === 'resolved' ? 'gold' : 'ghost'} size="sm" aria-current={filter === 'resolved' ? 'page' : undefined}>
          Resolved ({resolvedCount})
        </Button>
      </div>
      {schemaReady && (
        <div className="flex gap-2 mb-5 flex-wrap items-center" role="group" aria-label="Priority">
          <span className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
            Priority:
          </span>
          <Link href={hrefFor({ priority: null })} className={`fg-chip${!priorityFilter ? ' fg-chip-active' : ''}`} aria-current={!priorityFilter ? 'true' : undefined}>
            All
          </Link>
          {ISSUE_PRIORITIES.map((p) => (
            <Link key={p} href={hrefFor({ priority: p })} className={`fg-chip${priorityFilter === p ? ' fg-chip-active' : ''}`} aria-current={priorityFilter === p ? 'true' : undefined}>
              {PRIORITY_LABEL[p]}
            </Link>
          ))}
        </div>
      )}

      {issues.length === 0 && (
        <EmptyState
          icon={filter === 'open' ? CircleCheck : TriangleAlert}
          title={filter === 'open' ? 'No open issues' : 'No resolved issues yet'}
          body={filter === 'open' ? 'The house is in good shape.' : undefined}
        />
      )}

      <ul className="space-y-3">
        {issues.map((issue) => {
          const overdue = issue.status === 'open' && issue.due_date && issue.due_date < todayISO
          return (
            <li key={issue.id} className="fg-card p-4">
              <div className="flex items-start justify-between gap-3 mb-2 flex-wrap">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="fg-pill fg-pill-ghost text-xs">{issue.room_name}</span>
                    {schemaReady && (
                      <span className={`${PRIORITY_PILL[issue.priority]} text-xs`}>{PRIORITY_LABEL[issue.priority]}</span>
                    )}
                    {issue.category && <span className="fg-pill fg-pill-muted text-xs">{issue.category}</span>}
                    {issue.status === 'resolved' && <span className="fg-pill fg-pill-green text-xs">Resolved</span>}
                  </div>
                  <p className="text-base mb-1" style={{ color: 'var(--color-ink)', whiteSpace: 'pre-wrap' }}>
                    {issue.description}
                  </p>
                  <div className="text-xs fg-mono flex flex-wrap gap-x-3 gap-y-1" style={{ color: 'var(--color-muted)' }}>
                    <span>
                      Reported by {issue.creator_name} · {fmtDateTime(issue.created_at)}
                    </span>
                    {issue.assignee_name && (
                      <span className="inline-flex items-center gap-1">
                        <Icon icon={UserRound} size={12} /> {issue.assignee_name}
                      </span>
                    )}
                    {issue.due_date && (
                      <span className="inline-flex items-center gap-1" style={overdue ? { color: 'var(--color-red)' } : undefined}>
                        <Icon icon={CalendarClock} size={12} /> {overdue ? 'Overdue · ' : 'Due '}
                        {fmtDate(issue.due_date)}
                      </span>
                    )}
                  </div>
                  {issue.ai_summary && !isFamily && (
                    <div className="mt-2 p-2 text-sm rounded" style={{ background: 'var(--color-info-soft)', color: 'var(--color-ink)' }}>
                      <span className="text-xs fg-mono inline-flex items-center gap-1 mr-1" style={{ color: 'var(--color-muted)' }}>
                        <Icon icon={Sparkles} size={12} /> Suggested by AI
                        {isAdmin ? ' (you can change it)' : ''}:
                      </span>
                      {issue.ai_summary}
                    </div>
                  )}
                  {issue.status === 'resolved' && (
                    <div className="text-xs fg-mono mt-2 pt-2" style={{ color: 'var(--color-muted)', borderTop: '1px solid var(--color-warm)' }}>
                      Resolved by {issue.resolver_name ?? 'Unknown'}
                      {issue.resolved_at && <> · {fmtDateTime(issue.resolved_at)}</>}
                      {issue.resolution_note && (
                        <div className="mt-1" style={{ color: 'var(--color-ink)' }}>
                          {issue.resolution_note}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {isAdmin && (
                  <div className="flex gap-2 shrink-0 flex-wrap">
                    {schemaReady && (
                      <Button variant="ghost" size="sm" icon={<Icon icon={Pencil} size={14} />} onClick={() => setEditing(issue)}>
                        Edit
                      </Button>
                    )}
                    {issue.status === 'open' ? (
                      <Button
                        variant="gold"
                        size="sm"
                        loading={busy === issue.id}
                        onClick={() => {
                          setResolving(issue)
                          setResolveNote('')
                        }}
                      >
                        Mark resolved
                      </Button>
                    ) : (
                      <Button variant="ghost" size="sm" loading={busy === issue.id} icon={<Icon icon={RotateCcw} size={14} />} onClick={() => handleReopen(issue)}>
                        Reopen
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {issue.photos.length > 0 && (
                <div className="mt-3">
                  <AttachmentGallery attachments={issue.photos} currentUserId={profile.id} isAdmin={isAdmin} />
                </div>
              )}
            </li>
          )
        })}
      </ul>

      <Dialog
        open={!!resolving}
        onClose={() => setResolving(null)}
        title="Mark resolved"
        description={resolving ? `${resolving.room_name}: ${resolving.description}` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setResolving(null)}>
              Cancel
            </Button>
            <Button onClick={handleResolve} loading={!!resolving && busy === resolving.id}>
              Mark resolved
            </Button>
          </>
        }
      >
        <label className="fg-label" htmlFor="resolve-note">
          Note (optional — what did you do?)
        </label>
        <textarea
          id="resolve-note"
          value={resolveNote}
          onChange={(e) => setResolveNote(e.target.value)}
          rows={3}
          className="fg-input"
          placeholder="e.g. Tightened flush handle, ran fine after"
          maxLength={2000}
        />
      </Dialog>

      {editing && (
        <EditIssueDialog
          issue={editing}
          people={people}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            toast.success('Issue updated')
            startTransition(() => router.refresh())
          }}
        />
      )}
    </div>
  )
}

function EditIssueDialog({
  issue,
  people,
  onClose,
  onSaved,
}: {
  issue: IssueView
  people: { id: string; full_name: string }[]
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [priority, setPriority] = useState<IssuePriority>(issue.priority)
  const [assignee, setAssignee] = useState(issue.assigned_to ?? '')
  const [due, setDue] = useState(issue.due_date ?? '')
  const [category, setCategory] = useState(issue.category ?? '')
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    const r = await updateIssueMeta(issue.id, { priority, assigned_to: assignee, due_date: due, category })
    setSaving(false)
    if (r.error) {
      toast.error(r.error)
      return
    }
    onSaved()
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Edit issue"
      description={`${issue.room_name}: ${issue.description.slice(0, 120)}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <fieldset className="mb-4">
        <legend className="fg-label">
          Priority
          {issue.ai_summary && (
            <span className="ml-2 text-xs fg-mono inline-flex items-center gap-1" style={{ color: 'var(--color-muted)' }}>
              <Icon icon={Sparkles} size={12} /> Suggested by AI
            </span>
          )}
        </legend>
        <div className="flex gap-2 flex-wrap">
          {ISSUE_PRIORITIES.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={priority === p}
              onClick={() => setPriority(p)}
              className={`${PRIORITY_PILL[p]} text-xs`}
              style={{ cursor: 'pointer', outline: priority === p ? '2px solid var(--color-ink)' : undefined, outlineOffset: 2 }}
            >
              {PRIORITY_LABEL[p]}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="fg-label" htmlFor="issue-assignee">
            Assigned to
          </label>
          <select id="issue-assignee" className="fg-input" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="">Nobody</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="fg-label" htmlFor="issue-due">
            Due date
          </label>
          <input id="issue-due" type="date" className="fg-input" value={due} onChange={(e) => setDue(e.target.value)} />
        </div>
      </div>
      <div className="mt-3">
        <label className="fg-label" htmlFor="issue-category">
          Category
        </label>
        <input
          id="issue-category"
          className="fg-input"
          list="issue-category-list"
          value={category}
          maxLength={60}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="e.g. Plumbing"
        />
        <datalist id="issue-category-list">
          {CATEGORY_SUGGESTIONS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>
    </Dialog>
  )
}
