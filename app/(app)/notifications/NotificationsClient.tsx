'use client'

import { useRouter } from 'next/navigation'
import { useOptimistic, useTransition } from 'react'
import {
  Bell,
  CalendarCheck,
  CalendarDays,
  CalendarX,
  CheckCheck,
  ClipboardList,
  Megaphone,
  MessageCircle,
  PoundSterling,
  TriangleAlert,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'
import { Button, EmptyState, Icon, useToast } from '@/components/ui'
import type { NotificationRow } from '@/lib/types/new-tables'
import { markAllNotificationsRead, markNotificationRead } from './actions'

const KIND_ICON: Record<string, LucideIcon> = {
  booking_request: CalendarDays,
  booking_approved: CalendarCheck,
  booking_declined: CalendarX,
  booking_cancelled: CalendarX,
  announcement: Megaphone,
  chat_mention: MessageCircle,
  chat_booking: MessageCircle,
  task: ClipboardList,
  signup: UserPlus,
  issue: TriangleAlert,
  expense: PoundSterling,
}

type Action = { type: 'read'; id: string } | { type: 'readAll' }

export default function NotificationsClient({ initial }: { initial: NotificationRow[] }) {
  const router = useRouter()
  const toast = useToast()
  const [isPending, startTransition] = useTransition()
  const [items, apply] = useOptimistic(initial, (state: NotificationRow[], action: Action) => {
    const now = new Date().toISOString()
    return state.map((n) =>
      n.read_at || (action.type === 'read' && n.id !== action.id) ? n : { ...n, read_at: now },
    )
  })

  const unread = items.filter((n) => !n.read_at).length

  if (items.length === 0) {
    return (
      <EmptyState
        icon={Bell}
        title="Nothing here yet"
        body="Booking updates, mentions in chat, new tasks and announcements will show up here."
      />
    )
  }

  function open(n: NotificationRow) {
    startTransition(async () => {
      if (!n.read_at) {
        apply({ type: 'read', id: n.id })
        const res = await markNotificationRead(n.id)
        if (res.error) toast.error(res.error)
      }
      if (n.url) router.push(n.url)
    })
  }

  function readAll() {
    startTransition(async () => {
      apply({ type: 'readAll' })
      const res = await markAllNotificationsRead()
      if (res.error) toast.error(res.error)
      else toast.success('All caught up')
    })
  }

  const today = houseDay(new Date())
  const groups = [
    { label: 'Today', items: items.filter((n) => houseDay(new Date(n.created_at)) === today) },
    { label: 'Earlier', items: items.filter((n) => houseDay(new Date(n.created_at)) !== today) },
  ].filter((g) => g.items.length > 0)

  return (
    <div className="flex flex-col gap-6">
      {unread > 0 && (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            icon={<Icon icon={CheckCheck} size={16} />}
            onClick={readAll}
            disabled={isPending}
          >
            Mark all read
          </Button>
        </div>
      )}
      {groups.map((g) => (
        <section key={g.label} aria-labelledby={`inbox-${g.label}`}>
          <h2 id={`inbox-${g.label}`} className="fg-eyebrow mb-2">
            {g.label}
          </h2>
          <ul className="flex flex-col gap-2" role="list">
            {g.items.map((n) => (
              <li key={n.id}>
                <NotificationItem n={n} onOpen={() => open(n)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function NotificationItem({ n, onOpen }: { n: NotificationRow; onOpen: () => void }) {
  const unread = !n.read_at
  const icon = KIND_ICON[n.kind] ?? Bell
  return (
    <button
      type="button"
      onClick={onOpen}
      className="fg-card w-full text-left flex items-start gap-3 p-3"
      style={{
        cursor: 'pointer',
        background: unread ? 'var(--color-gold-tint)' : undefined,
        borderColor: unread ? 'var(--color-gold-border)' : undefined,
      }}
      aria-label={`${unread ? 'Unread: ' : ''}${n.title}`}
    >
      <span
        className="flex items-center justify-center shrink-0 rounded-full"
        style={{
          width: 36,
          height: 36,
          background: unread ? 'var(--color-surface)' : 'var(--color-hover)',
          color: unread ? 'var(--color-gold-text)' : 'var(--color-muted)',
        }}
      >
        <Icon icon={icon} size={18} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="flex items-baseline gap-2">
          <span
            className="flex-1 min-w-0 truncate"
            style={{ fontWeight: unread ? 700 : 500, color: 'var(--color-ink)' }}
          >
            {n.title}
          </span>
          <time
            dateTime={n.created_at}
            suppressHydrationWarning
            className="shrink-0"
            style={{ fontSize: 'var(--text-meta)', color: 'var(--color-muted)' }}
          >
            {formatWhen(n.created_at)}
          </time>
        </span>
        {n.body && (
          <span
            className="block mt-0.5"
            style={{
              fontSize: 'var(--text-small)',
              color: 'var(--color-muted)',
              overflow: 'hidden',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
            }}
          >
            {n.body}
          </span>
        )}
      </span>
      {unread && (
        <span
          aria-hidden="true"
          className="shrink-0 rounded-full mt-2"
          style={{ width: 8, height: 8, background: 'var(--color-gold)' }}
        />
      )}
    </button>
  )
}

// Times are shown in the house's timezone so server and client render agree.
const TZ = 'Europe/London'
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
const dateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short' })

function houseDay(d: Date): string {
  return dayFmt.format(d)
}

function formatWhen(iso: string): string {
  const d = new Date(iso)
  const mins = Math.round((new Date().getTime() - d.getTime()) / 60000)
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m ago`
  if (houseDay(d) === houseDay(new Date())) return timeFmt.format(d)
  return dateFmt.format(d)
}
