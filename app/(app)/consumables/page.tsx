import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Package } from 'lucide-react'
import { requireRole, APPROVED_ROLES } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { isFeatureEnabled } from '@/lib/feature-flags'
import { isMissingSchemaError, type ConsumableRow } from '@/lib/types/new-tables'
import { EmptyState, PageHeader } from '@/components/ui'
import SchemaHint from '../SchemaHint'
import ConsumablesClient from './ConsumablesClient'

export const metadata: Metadata = { title: 'Consumables' }

export default async function ConsumablesPage() {
  const profile = await requireRole(APPROVED_ROLES)
  if (profile.role !== 'admin' && profile.role !== 'cleaner') redirect('/house')
  if (!(await isFeatureEnabled('consumables'))) redirect(profile.role === 'admin' ? '/dashboard' : '/housekeeping')

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('consumables')
    .select('id, name, location, unit, quantity, low_threshold, notes, updated_at, updated_by')
    .order('location', { ascending: true, nullsFirst: false })
    .order('name')

  if (error && isMissingSchemaError(error)) {
    return (
      <div>
        <PageHeader title="Consumables" description="Stock levels for the things the house runs on." />
        <SchemaHint show={profile.role === 'admin'} feature="Consumables" />
        <EmptyState icon={Package} title="Consumables aren’t set up yet" body="This section will appear once the database has been updated." />
      </div>
    )
  }

  const items: ConsumableRow[] = ((data as ConsumableRow[] | null) ?? []).map((r) => ({
    ...r,
    quantity: Number(r.quantity),
    low_threshold: Number(r.low_threshold),
  }))

  return <ConsumablesClient items={items} isAdmin={profile.role === 'admin'} loadError={error?.message ?? null} />
}
