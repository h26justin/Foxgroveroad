import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { APPROVED_ROLES, requireRole } from '@/lib/auth'
import { todayISO } from '@/lib/dates'
import { isFeatureEnabled } from '@/lib/feature-flags'
import { loadGathering } from '@/lib/gatherings/data'
import { createClient } from '@/lib/supabase/server'
import GatheringClient from './GatheringClient'
import { TABS, type Tab } from './tabs'

export const metadata: Metadata = { title: 'Gathering' }

export default async function GatheringPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const [{ id }, { tab }] = await Promise.all([params, searchParams])
  const profile = await requireRole(APPROVED_ROLES)
  if (!(await isFeatureEnabled('gatherings'))) redirect('/')
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const supabase = await createClient()
  const [data, people] = await Promise.all([
    loadGathering(id),
    supabase.from('profiles').select('id, full_name').neq('role', 'pending').eq('is_deleted', false).order('full_name'),
  ])
  if (!data) notFound()
  return (
    <GatheringClient
      data={data}
      people={(people.data ?? []) as { id: string; full_name: string }[]}
      canEdit={profile.role !== 'cleaner'}
      today={todayISO()}
      initialTab={TABS.some((t) => t.key === tab) ? (tab as Tab) : 'plan'}
    />
  )
}
