import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Wrench } from 'lucide-react'
import { requireRole, APPROVED_ROLES } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { isFeatureEnabled } from '@/lib/feature-flags'
import { todayISO } from '@/lib/dates'
import { isMissingSchemaError, type MaintenanceItemRow } from '@/lib/types/new-tables'
import { EmptyState, PageHeader } from '@/components/ui'
import SchemaHint from '../SchemaHint'
import MaintenanceClient from './MaintenanceClient'

export const metadata: Metadata = { title: 'Maintenance' }

export default async function MaintenancePage() {
  const profile = await requireRole(APPROVED_ROLES)
  if (!(await isFeatureEnabled('maintenance'))) redirect(profile.role === 'cleaner' ? '/housekeeping' : '/house')

  const supabase = await createClient()
  const [itemsRes, contactsRes] = await Promise.all([
    supabase
      .from('maintenance_items')
      .select('id, name, category, frequency_months, last_done_on, next_due_on, contact_id, notes, created_at')
      .order('next_due_on', { ascending: true, nullsFirst: false })
      .order('name'),
    supabase.from('contacts').select('id, name, phone, kind').order('name'),
  ])

  if (itemsRes.error && isMissingSchemaError(itemsRes.error)) {
    return (
      <div>
        <PageHeader title="Maintenance" description="Planned checks and services for the house." />
        <SchemaHint show={profile.role === 'admin'} feature="Maintenance schedule" />
        <EmptyState icon={Wrench} title="The maintenance schedule isn’t set up yet" body="This section will appear once the database has been updated." />
      </div>
    )
  }

  return (
    <MaintenanceClient
      items={(itemsRes.data as MaintenanceItemRow[] | null) ?? []}
      contacts={(contactsRes.data as { id: string; name: string; phone: string | null; kind: string }[] | null) ?? []}
      isAdmin={profile.role === 'admin'}
      today={todayISO()}
      loadError={itemsRes.error?.message ?? null}
    />
  )
}
