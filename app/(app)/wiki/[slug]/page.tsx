import { Star } from 'lucide-react'
import { Icon, PageHeader } from '@/components/ui'
import { notFound } from 'next/navigation'
import { requireProfile } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { renderWikiBody } from '@/lib/wiki-render'
import WikiPageActions from './WikiPageActions'

export const revalidate = 60

export default async function WikiPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const [profile, supabase, { slug }] = await Promise.all([
    requireProfile(),
    createClient(),
    params,
  ])

  const { data: page } = await supabase
    .from('wiki_pages')
    .select(
      'id, slug, title, body, is_pinned, updated_at, updated_by, updater:profiles!wiki_pages_updated_by_fkey(full_name)',
    )
    .eq('slug', slug)
    .maybeSingle()

  if (!page) notFound()
  const p = page as unknown as {
    id: string
    slug: string
    title: string
    body: string
    is_pinned: boolean
    updated_at: string
    updater: { full_name: string | null } | null
  }
  const isAdmin = profile.role === 'admin'
  const updaterName = p.updater?.full_name ?? null

  return (
    <div className="max-w-2xl">
      <PageHeader
        back={{ href: '/wiki', label: 'House info' }}
        title={
          <span className="inline-flex items-center gap-2">
            {p.is_pinned && <Icon icon={Star} size={20} label="Pinned" className="fg-tone-gold" fill="currentColor" />}
            {p.title}
          </span>
        }
        actions={
          isAdmin && (
            <WikiPageActions id={p.id} slug={p.slug} title={p.title} body={p.body} isPinned={p.is_pinned} />
          )
        }
        className="mb-2"
      />

      <div
        className="text-meta mb-6 fg-muted"
      >
        Updated{' '}
        {new Date(p.updated_at).toLocaleString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })}
        {updaterName && <> · by {updaterName}</>}
      </div>

      <article className="fg-card p-6">{renderWikiBody(p.body)}</article>
    </div>
  )
}
