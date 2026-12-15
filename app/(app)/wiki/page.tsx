import Link from 'next/link'
import { BookOpen, Plus, Star } from 'lucide-react'
import { requireProfile } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { getUserPrefs } from '@/lib/user-prefs'
import { redirect } from 'next/navigation'
import { aiEnabled } from '@/lib/ai/client'
import { Button, EmptyState, Icon, PageHeader } from '@/components/ui'
import { AskHouse } from './AskHouse'

export const revalidate = 60

type WikiListRow = {
  id: string
  slug: string
  title: string
  is_pinned: boolean | null
  updated_at: string
  updater: { full_name: string | null } | null
}

export default async function WikiIndexPage() {
  const [profile, supabase] = await Promise.all([
    requireProfile(),
    createClient(),
  ])

  const prefs = await getUserPrefs(profile.id)
  if (!prefs.show_wiki) redirect('/dashboard')

  const { data: rows } = await supabase
    .from('wiki_pages')
    .select('id, slug, title, is_pinned, updated_at, updated_by, updater:profiles!wiki_pages_updated_by_fkey(full_name)')
    .order('is_pinned', { ascending: false })
    .order('title')

  const pages = ((rows ?? []) as unknown as WikiListRow[]).map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    is_pinned: !!p.is_pinned,
    updated_at: p.updated_at,
    updater_name: p.updater?.full_name ?? null,
  }))

  const isAdmin = profile.role === 'admin'
  const showAsk = profile.role !== 'pending' && pages.length > 0 && (await aiEnabled())

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="House info"
        description="How to do things in the house. Boiler, alarm, wifi quirks."
        actions={
          isAdmin && (
            <Button href="/wiki/new" variant="gold" icon={<Icon icon={Plus} size={18} />}>
              New page
            </Button>
          )
        }
      />

      {showAsk && <AskHouse />}

      {pages.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No pages yet"
          body={isAdmin ? 'Add your first how-to — the boiler is a good place to start.' : 'Ask the admin to add a how-to.'}
          action={
            isAdmin && (
              <Button href="/wiki/new" variant="gold" icon={<Icon icon={Plus} size={18} />}>
                New page
              </Button>
            )
          }
        />
      ) : (
        <ul className="space-y-2">
          {pages.map((p) => (
            <li key={p.id}>
              <Link
                href={`/wiki/${p.slug}`}
                className={`fg-card fg-card-hover p-4 block${p.is_pinned ? ' fg-card-accent-gold' : ''}`}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-body font-semibold fg-ink inline-flex items-center gap-1.5">
                    {p.is_pinned && (
                      <Icon icon={Star} size={14} label="Pinned" className="fg-tone-gold" fill="currentColor" />
                    )}
                    {p.title}
                  </span>
                  <span className="text-meta shrink-0 fg-muted">
                    Updated{' '}
                    {new Date(p.updated_at).toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
