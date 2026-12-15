import { redirect } from 'next/navigation'
import { requireProfile } from '@/lib/auth'
import { PageHeader } from '@/components/ui'
import NewWikiPageClient from './NewWikiPageClient'

export default async function NewWikiPage() {
  const profile = await requireProfile()
  if (profile.role !== 'admin') redirect('/wiki')

  return (
    <div className="max-w-2xl">
      <PageHeader back={{ href: '/wiki', label: 'House info' }} title="New how-to page" />
      <NewWikiPageClient />
    </div>
  )
}
