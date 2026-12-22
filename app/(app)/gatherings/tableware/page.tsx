import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { APPROVED_ROLES, requireRole } from '@/lib/auth'
import { isFeatureEnabled } from '@/lib/feature-flags'
import { createClient } from '@/lib/supabase/server'
import type { Tableware } from '@/lib/types/gatherings'
import TablewareClient from './TablewareClient'

export const metadata: Metadata = { title: 'Tableware' }

export default async function TablewarePage() {
  const profile = await requireRole(APPROVED_ROLES)
  if (!(await isFeatureEnabled('gatherings'))) redirect('/')
  const supabase = await createClient()
  const { data, error } = await supabase.from('tableware').select('id, name, category, quantity, location, notes').order('category').order('name')
  return <TablewareClient rows={(data ?? []) as Tableware[]} canEdit={profile.role !== 'cleaner' && !error} loadError={error ? 'Tableware couldn’t be loaded.' : null} />
}
