import Link from 'next/link'
import {
  Ban,
  BellOff,
  Circle,
  History,
  Mail,
  Megaphone,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Undo2,
  UserCheck,
  UserCog,
  type LucideIcon,
} from 'lucide-react'
import { EmptyState, Icon, PageHeader } from '@/components/ui'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'

export const revalidate = 30

const ACTION_LABELS: Record<string, string> = {
  'user.role.update': 'Role changed',
  'user.ban.toggle': 'Account disabled/re-enabled',
  'user.delete': 'User deleted',
  'user.email.update': 'Email rotated',
  'user.approve_pending': 'Pending user approved',
  'booking.approve': 'Booking approved',
  'booking.decline': 'Booking declined',
  'booking.cancel': 'Booking cancelled',
  'booking.delete_permanently': 'Booking permanently deleted',
  'announcement.create': 'Announcement posted',
  'announcement.retire': 'Announcement retired',
}

const ACTION_ICONS: Record<string, LucideIcon> = {
  'user.role.update': UserCog,
  'user.ban.toggle': Ban,
  'user.delete': Trash2,
  'user.email.update': Mail,
  'user.approve_pending': UserCheck,
  'booking.approve': ThumbsUp,
  'booking.decline': ThumbsDown,
  'booking.cancel': Undo2,
  'booking.delete_permanently': Trash2,
  'announcement.create': Megaphone,
  'announcement.retire': BellOff,
}

type AuditRow = {
  id: string
  action: string
  target_kind: string | null
  target_id: string | null
  payload: Record<string, unknown> | null
  created_at: string
  actor: { full_name: string | null } | null
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string }>
}) {
  const [, sp, supabase] = await Promise.all([
    requireAdmin(),
    searchParams,
    createClient(),
  ])
  const filter = sp.action ?? null

  // Pull last 200 events, optionally filtered by action.
  let query = supabase
    .from('admin_audit')
    .select(
      'id, actor_id, action, target_kind, target_id, payload, created_at, actor:profiles!admin_audit_actor_id_fkey(full_name)',
    )
    .order('created_at', { ascending: false })
    .limit(200)
  if (filter) query = query.eq('action', filter)

  const { data: events } = await query
  const rows = (events ?? []) as unknown as AuditRow[]

  const allActions = Array.from(
    new Set(rows.map((r) => r.action as string)),
  ).sort()

  return (
    <div className="max-w-3xl">
      <PageHeader
        back={{ href: '/admin/team', label: 'Admin' }}
        title="Audit log"
        description="Append-only record of destructive or sensitive admin actions. Most recent first. Limited to 200 events."
      />

      {allActions.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-6">
          <Link
            href="/admin/audit"
            className={`fg-chip${filter === null ? ' fg-chip-active' : ''}`}
            aria-current={filter === null ? 'true' : undefined}
          >
            All
          </Link>
          {allActions.map((a) => (
            <Link
              key={a}
              href={`/admin/audit?action=${encodeURIComponent(a)}`}
              className={`fg-chip${filter === a ? ' fg-chip-active' : ''}`}
              aria-current={filter === a ? 'true' : undefined}
            >
              {ACTION_LABELS[a] ?? a}
            </Link>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState
          icon={History}
          title="No events yet"
          body="Admin actions logged from now on will appear here."
        />
      ) : (
        <div className="space-y-2">
          {rows.map((r) => {
            const actorName = r.actor?.full_name ?? 'Unknown actor'
            const label = ACTION_LABELS[r.action] ?? r.action
            const icon = ACTION_ICONS[r.action] ?? Circle
            const payload = r.payload ?? {}
            const payloadEntries = Object.entries(payload).filter(
              ([, v]) => v !== null && v !== '',
            )
            return (
              <div key={r.id} className="fg-card p-3 text-small">
                <div className="flex items-start gap-3">
                  <span className="fg-icon-chip fg-icon-chip--sm">
                    <Icon icon={icon} size={16} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="fg-ink">
                      <span className="font-semibold">{actorName}</span>{' '}
                      — {label}
                    </div>
                    {payloadEntries.length > 0 && (
                      <div
                        className="text-meta mt-1 fg-muted"
                      >
                        {payloadEntries.map(([k, v]) => (
                          <span key={k} className="mr-3">
                            {k}: {String(v)}
                          </span>
                        ))}
                      </div>
                    )}
                    <div
                      className="text-meta mt-1 fg-muted"
                    >
                      {new Date(r.created_at).toLocaleString('en-GB', { timeZone: 'Europe/London' })}
                      {r.target_id && (
                        <>
                          {' · '}
                          target {r.target_kind ?? '?'}: {r.target_id.slice(0, 8)}…
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
