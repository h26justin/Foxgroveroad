import Link from 'next/link'
import type { Metadata } from 'next'
import { BookOpen, CalendarDays, DoorOpen, Luggage, NotebookTabs, Search, TriangleAlert } from 'lucide-react'
import { requireRole, APPROVED_ROLES } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Button, EmptyState, Icon, PageHeader, type LucideIcon } from '@/components/ui'

export const metadata: Metadata = { title: 'Search' }

type Hit = { id: string; title: string; detail?: string | null; href: string }
type Group = { key: string; label: string; icon: LucideIcon; hits: Hit[] }

/** Strip characters that would break a PostgREST or()/ilike filter. */
function sanitize(q: string): string {
  return q
    .replace(/[%_*,()\\"'.:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
}

function snippet(text: string | null | undefined, term: string, len = 120): string | null {
  if (!text) return null
  const flat = text.replace(/\s+/g, ' ')
  const i = flat.toLowerCase().indexOf(term.toLowerCase())
  if (i < 0) return flat.slice(0, len) + (flat.length > len ? '…' : '')
  const start = Math.max(0, i - 40)
  return (start > 0 ? '…' : '') + flat.slice(start, start + len) + (start + len < flat.length ? '…' : '')
}

function fmtDate(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [profile, sp] = await Promise.all([requireRole(APPROVED_ROLES), searchParams])
  const raw = (sp.q ?? '').slice(0, 200)
  const term = sanitize(raw)
  const role = profile.role
  const isAdmin = role === 'admin'
  const canSeeBookings = role === 'admin' || role === 'family'

  let groups: Group[] = []
  if (term.length >= 2) {
    const supabase = await createClient()
    const like = `%${term}%`
    // Quoted so spaces survive inside or() lists (quotes are stripped by sanitize()).
    const orLike = `"${like}"`
    const LIMIT = 8

    const empty = Promise.resolve({ data: [] as never[] })
    const [wikiRes, contactsRes, issuesRes, bookingsRes, guestsRes, roomsRes] = await Promise.all([
      supabase
        .from('wiki_pages')
        .select('id, slug, title, body')
        .or(`title.ilike.${orLike},body.ilike.${orLike}`)
        .order('is_pinned', { ascending: false })
        .limit(LIMIT),
      supabase
        .from('contacts')
        .select('id, name, kind, phone, email, notes')
        .or(`name.ilike.${orLike},notes.ilike.${orLike},kind.ilike.${orLike},email.ilike.${orLike},phone.ilike.${orLike}`)
        .order('name')
        .limit(LIMIT),
      (() => {
        let q = supabase
          .from('issues')
          .select('id, description, status, created_at, rooms:rooms!issues_room_id_fkey(name)')
          .ilike('description', like)
          .order('created_at', { ascending: false })
          .limit(LIMIT)
        if (role === 'family') q = q.eq('created_by', profile.id)
        return q
      })(),
      canSeeBookings
        ? supabase
            .from('bookings')
            .select('id, guest_name, check_in, check_out, status')
            .ilike('guest_name', like)
            .order('check_in', { ascending: false })
            .limit(LIMIT)
        : empty,
      isAdmin
        ? supabase
            .from('guests')
            .select('id, full_name, general_notes')
            .or(`full_name.ilike.${orLike},general_notes.ilike.${orLike}`)
            .order('full_name')
            .limit(LIMIT)
        : empty,
      supabase
        .from('rooms')
        .select('id, name, description, room_type')
        .or(`name.ilike.${orLike},description.ilike.${orLike}`)
        .order('name')
        .limit(LIMIT),
    ])

    /* eslint-disable @typescript-eslint/no-explicit-any */
    const rows = (r: { data: unknown }) => ((r.data as any[]) ?? [])
    groups = [
      {
        key: 'wiki',
        label: 'How-to pages',
        icon: BookOpen,
        hits: rows(wikiRes).map((w) => ({ id: w.id, title: w.title, detail: snippet(w.body, term), href: `/wiki/${w.slug}` })),
      },
      {
        key: 'contacts',
        label: 'Contacts',
        icon: NotebookTabs,
        hits: rows(contactsRes).map((c) => ({
          id: c.id,
          title: c.name,
          detail: [c.kind, c.phone, c.email].filter(Boolean).join(' · ') || snippet(c.notes, term),
          href: '/contacts',
        })),
      },
      {
        key: 'issues',
        label: 'Issues',
        icon: TriangleAlert,
        hits: rows(issuesRes).map((i) => ({
          id: i.id,
          title: snippet(i.description, term, 90) ?? 'Issue',
          detail: `${i.rooms?.name ?? 'Room'} · ${i.status === 'open' ? 'Open' : 'Resolved'}`,
          href: i.status === 'open' ? '/issues' : '/issues?filter=resolved',
        })),
      },
      {
        key: 'bookings',
        label: 'Bookings',
        icon: CalendarDays,
        hits: rows(bookingsRes).map((b) => ({
          id: b.id,
          title: b.guest_name,
          detail: `${fmtDate(b.check_in)} → ${fmtDate(b.check_out)} · ${b.status}`,
          href: '/bookings',
        })),
      },
      {
        key: 'guests',
        label: 'Guest profiles',
        icon: Luggage,
        hits: rows(guestsRes).map((g) => ({
          id: g.id,
          title: g.full_name,
          detail: snippet(g.general_notes, term),
          href: `/admin/guests/${g.id}`,
        })),
      },
      {
        key: 'rooms',
        label: 'Rooms',
        icon: DoorOpen,
        hits: rows(roomsRes).map((r) => ({
          id: r.id,
          title: r.name,
          detail: snippet(r.description, term) ?? r.room_type,
          href: isAdmin ? `/admin/rooms/${r.id}` : role === 'cleaner' ? `/housekeeping?room=${r.id}` : '/house',
        })),
      },
    ].filter((g) => g.hits.length > 0)
    /* eslint-enable @typescript-eslint/no-explicit-any */
  }

  const total = groups.reduce((n, g) => n + g.hits.length, 0)

  return (
    <div>
      <PageHeader title="Search" description="How-to pages, contacts, issues, rooms and bookings." />

      <form role="search" action="/search" method="get" className="flex gap-2 mb-6">
        <label htmlFor="search-q" className="fg-sr-only">
          Search
        </label>
        <input
          id="search-q"
          name="q"
          type="search"
          defaultValue={raw}
          placeholder="e.g. boiler, plumber, Blue room"
          className="fg-input"
          autoFocus
          autoComplete="off"
          enterKeyHint="search"
          maxLength={200}
        />
        <Button type="submit" icon={<Icon icon={Search} size={16} />}>
          Search
        </Button>
      </form>

      {raw && term.length < 2 && (
        <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
          Type at least two letters.
        </p>
      )}

      {term.length >= 2 && total === 0 && (
        <EmptyState icon={Search} title={`Nothing found for “${raw}”`} body="Try a shorter word or a different spelling." />
      )}

      {total > 0 && (
        <p className="text-xs fg-mono mb-4" role="status" style={{ color: 'var(--color-muted)' }}>
          {total} result{total === 1 ? '' : 's'} for “{raw}”
        </p>
      )}

      <div className="space-y-6">
        {groups.map((g) => (
          <section key={g.key} aria-labelledby={`search-${g.key}`}>
            <h2 id={`search-${g.key}`} className="fg-section-label flex items-center gap-2">
              <Icon icon={g.icon} size={16} /> {g.label}
            </h2>
            <ul className="fg-card" style={{ padding: 0 }}>
              {g.hits.map((h, i) => (
                <li key={h.id} style={i > 0 ? { borderTop: '1px solid var(--color-warm)' } : undefined}>
                  <Link href={h.href} className="block px-4 py-3 fg-card-hover" style={{ color: 'var(--color-ink)' }}>
                    <div className="text-sm font-medium">{h.title}</div>
                    {h.detail && (
                      <div className="text-xs mt-0.5" style={{ color: 'var(--color-muted)' }}>
                        {h.detail}
                      </div>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
