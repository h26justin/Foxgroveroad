import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { PartyPopper } from 'lucide-react'
import { APPROVED_ROLES, requireRole } from '@/lib/auth'
import { todayISO } from '@/lib/dates'
import { isFeatureEnabled } from '@/lib/feature-flags'
import { GATHERING_COLS } from '@/lib/gatherings/data'
import { createClient } from '@/lib/supabase/server'
import type { Gathering } from '@/lib/types/gatherings'
import { isMissingSchemaError } from '@/lib/types/new-tables'
import { EmptyState, PageHeader } from '@/components/ui'
import SchemaHint from '../SchemaHint'
import GatheringsList from './GatheringsList'

export const metadata: Metadata = { title: 'Gatherings' }

export default async function GatheringsPage() {
  const profile = await requireRole(APPROVED_ROLES)
  if (!(await isFeatureEnabled('gatherings'))) redirect('/')
  const supabase = await createClient()
  const { data, error } = await supabase.from('gatherings').select(GATHERING_COLS).order('starts_on', { ascending: false })
  if (error && isMissingSchemaError(error)) {
    return (
      <div>
        <PageHeader title="Gatherings" description="Christmas, birthdays and big weekends." />
        <SchemaHint show={profile.role === 'admin'} feature="Gatherings" file="db/12_gatherings.sql" />
        <EmptyState icon={PartyPopper} title="Gatherings aren’t set up yet" body="This section will appear once the database has been updated." />
      </div>
    )
  }
  return (
    <GatheringsList
      gatherings={(data ?? []) as Gathering[]}
      canEdit={profile.role !== 'cleaner'}
      today={todayISO()}
      loadError={error?.message ?? null}
    />
  )
}
