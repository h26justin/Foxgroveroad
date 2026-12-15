'use client'

import { useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { MessageCircle, Send, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button, EmptyState, Icon, PageHeader, useToast } from '@/components/ui'
import { postMessage, softDeleteMessage } from './actions'

type Message = {
  id: string
  body: string
  author_id: string
  author_name: string
  author_role: string
  created_at: string
  /** Optimistic, not yet confirmed by the server. */
  pending?: boolean
}

type MessageRow = {
  id: string
  scope: string
  body: string
  author_id: string
  created_at: string
  deleted_at: string | null
}

/** Fallback poll interval, only used if the realtime channel fails. */
const FALLBACK_POLL_MS = 60_000
/**
 * Safety-net refresh while the tab is visible. Realtime can report
 * SUBSCRIBED yet deliver nothing (e.g. `messages` not yet in the
 * supabase_realtime publication before db/11 is applied), so never rely
 * on it alone.
 */
const SAFETY_POLL_MS = 45_000

function timeAgo(iso: string): string {
  const sec = Math.max(0, Math.round((new Date().getTime() - new Date(iso).getTime()) / 1000))
  if (sec < 45) return 'just now'
  if (sec < 60 * 60) return `${Math.max(1, Math.round(sec / 60))} min ago`
  if (sec < 60 * 60 * 24) return `${Math.round(sec / 3600)} hr ago`
  if (sec < 60 * 60 * 24 * 7) return `${Math.round(sec / (3600 * 24))} d ago`
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' })
}

function fullTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/London',
  })
}

const ROLE_ICON: Record<string, string> = {
  admin: '👑',
  family: '🏡',
  cleaner: '🧹',
}

export default function ChatClient({
  messages,
  currentUserId,
  currentUserName,
  currentUserRole,
  isAdmin,
}: {
  messages: Message[]
  currentUserId: string
  currentUserName: string
  currentUserRole: string
  isAdmin: boolean
}) {
  const router = useRouter()
  const toast = useToast()
  const [isPending, startTransition] = useTransition()
  const [body, setBody] = useState('')
  const [live, setLive] = useState<Message[]>([])
  const [removed, setRemoved] = useState<Set<string>>(() => new Set())
  const [connection, setConnection] = useState<'connecting' | 'live' | 'polling'>('connecting')
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  // Known authors, so realtime INSERTs can render immediately without a
  // round-trip for the profile join.
  const authorsRef = useRef(new Map<string, { name: string; role: string }>())
  useEffect(() => {
    authorsRef.current.set(currentUserId, { name: currentUserName, role: currentUserRole })
    for (const m of messages) authorsRef.current.set(m.author_id, { name: m.author_name, role: m.author_role })
  }, [messages, currentUserId, currentUserName, currentUserRole])

  // ── Realtime: messages INSERT / UPDATE (soft-delete) ────────────────
  useEffect(() => {
    const supabase = createClient()
    let refreshTimer: ReturnType<typeof setTimeout> | null = null
    let pollTimer: ReturnType<typeof setInterval> | null = null

    // Reconcile with the server (joins, ordering) shortly after events.
    const scheduleRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer)
      refreshTimer = setTimeout(() => router.refresh(), 1500)
    }
    const startPolling = () => {
      if (pollTimer) return
      setConnection('polling')
      pollTimer = setInterval(() => router.refresh(), FALLBACK_POLL_MS)
    }
    const stopPolling = () => {
      if (pollTimer) clearInterval(pollTimer)
      pollTimer = null
    }

    const channel = supabase
      .channel('chat:general')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: 'scope=eq.general' }, (payload) => {
        const row = payload.new as MessageRow
        if (row.deleted_at) return
        const author = authorsRef.current.get(row.author_id)
        if (author) {
          setLive((prev) =>
            prev.some((m) => m.id === row.id)
              ? prev
              : [
                  {
                    id: row.id,
                    body: row.body,
                    author_id: row.author_id,
                    author_name: author.name,
                    author_role: author.role,
                    created_at: row.created_at,
                  },
                  ...prev,
                ],
          )
        }
        scheduleRefresh()
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: 'scope=eq.general' }, (payload) => {
        const row = payload.new as MessageRow
        if (row.deleted_at) setRemoved((prev) => new Set(prev).add(row.id))
        scheduleRefresh()
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          stopPolling()
          setConnection('live')
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          startPolling()
        }
      })

    // Catch up after the tab was in the background (mobile PWAs suspend sockets).
    const onVisible = () => {
      if (document.visibilityState === 'visible') router.refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    const safetyTimer = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, SAFETY_POLL_MS)

    return () => {
      clearInterval(safetyTimer)
      document.removeEventListener('visibilitychange', onVisible)
      if (refreshTimer) clearTimeout(refreshTimer)
      stopPolling()
      void supabase.removeChannel(channel)
    }
  }, [router])

  // Server rows + realtime rows not yet in the server payload, minus deletions.
  const merged = useMemo(() => {
    const byId = new Map<string, Message>()
    for (const m of messages) byId.set(m.id, m)
    for (const m of live) if (!byId.has(m.id)) byId.set(m.id, m)
    return [...byId.values()]
      .filter((m) => !removed.has(m.id))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  }, [messages, live, removed])

  const [shown, addOptimistic] = useOptimistic(merged, (state: Message[], m: Message) => [m, ...state])

  function submit() {
    const text = body.trim()
    if (!text) return
    const fd = new FormData()
    fd.set('body', text)
    fd.set('scope', 'general')
    setBody('')
    startTransition(async () => {
      addOptimistic({
        id: `pending-${crypto.randomUUID()}`,
        body: text,
        author_id: currentUserId,
        author_name: currentUserName,
        author_role: currentUserRole,
        created_at: new Date().toISOString(),
        pending: true,
      })
      const r = await postMessage(fd)
      if (r.error) {
        setBody(text)
        toast.error(r.error)
        return
      }
      textareaRef.current?.focus()
    })
  }

  function handleDelete(id: string) {
    setRemoved((prev) => new Set(prev).add(id))
    startTransition(async () => {
      const r = await softDeleteMessage(id)
      if (r.error) {
        setRemoved((prev) => {
          const next = new Set(prev)
          next.delete(id)
          return next
        })
        toast.error(r.error)
      }
    })
  }

  const statusText =
    connection === 'live'
      ? 'Live: new messages appear instantly.'
      : connection === 'polling'
        ? 'Reconnecting: checking for new messages every minute.'
        : 'Connecting…'

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="House chat"
        description={
          <>
            One thread for the whole house. Mention someone with @name to notify them.{' '}
            <span className="fg-mono" style={{ fontSize: 'var(--text-meta)' }} aria-live="polite">
              {statusText}
            </span>
          </>
        }
      />

      {/* Compose */}
      <div className="fg-card p-4 mb-6">
        <label htmlFor="chat-compose" className="fg-sr-only">
          Message
        </label>
        <textarea
          id="chat-compose"
          ref={textareaRef}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            // Cmd/Ctrl + Enter submits
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault()
              submit()
            }
          }}
          rows={3}
          maxLength={2000}
          placeholder="Anything to say to the house?"
          className="fg-input"
        />
        <div className="flex items-center justify-between mt-2 flex-wrap gap-2">
          <div className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
            {body.length > 0 ? `${body.length}/2000 · ⌘+Enter to post` : ''}
          </div>
          <Button
            type="button"
            onClick={submit}
            disabled={!body.trim()}
            icon={<Icon icon={Send} size={16} />}
          >
            Post
          </Button>
        </div>
      </div>

      {/* Thread */}
      {shown.length === 0 ? (
        <EmptyState icon={MessageCircle} title="Nothing here yet" body="Start the conversation." />
      ) : (
        <ul className="space-y-3" role="list" aria-busy={isPending}>
          {shown.map((m) => {
            const isMine = m.author_id === currentUserId
            const canDelete = !m.pending && (isMine || isAdmin)
            return (
              <li
                key={m.id}
                className="fg-card p-3"
                style={{
                  opacity: m.pending ? 0.6 : 1,
                  ...(isMine
                    ? { borderLeftWidth: 4, borderLeftStyle: 'solid', borderLeftColor: 'var(--color-gold)' }
                    : null),
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs fg-mono mb-1 flex items-center gap-2 flex-wrap">
                      <span aria-hidden style={{ fontSize: 12, lineHeight: 1 }}>
                        {ROLE_ICON[m.author_role] ?? '🏡'}
                      </span>
                      <strong style={{ color: 'var(--color-ink)' }}>
                        {m.author_name}
                        {isMine && ' (you)'}
                      </strong>
                      <span title={fullTime(m.created_at)} style={{ color: 'var(--color-muted)' }} suppressHydrationWarning>
                        {m.pending ? 'sending…' : timeAgo(m.created_at)}
                      </span>
                    </div>
                    <div className="text-sm whitespace-pre-wrap break-words" style={{ color: 'var(--color-ink)' }}>
                      {m.body}
                    </div>
                  </div>
                  {canDelete && (
                    <Button
                      variant="subtle"
                      size="sm"
                      iconOnly
                      onClick={() => handleDelete(m.id)}
                      aria-label="Delete message"
                      className="shrink-0"
                    >
                      <Icon icon={X} size={14} />
                    </Button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
