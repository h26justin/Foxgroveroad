import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/ui'
import { requireProfile } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { todayISO } from '@/lib/dates'
import { annotatePlants, type Plant, type PlantWatering } from '@/lib/plants'
import PlantsAdminClient from './PlantsAdminClient'

export const dynamic = 'force-dynamic'

export default async function AdminPlantsPage() {
  const profile = await requireProfile()
  if (profile.role !== 'admin') {
    redirect('/dashboard')
  }
  const supabase = await createClient()
  const today = todayISO()

  const [plantsRes, wateringsRes] = await Promise.all([
    supabase
      .from('plants')
      .select('id, name, location, frequency_days, notes, position')
      .order('position'),
    supabase
      .from('plant_waterings')
      .select('id, plant_id, watered_by, watered_at, watered_at_date')
      .order('watered_at', { ascending: false })
      .limit(200),
  ])

  const plants = (plantsRes.data ?? []) as Plant[]
  const waterings = (wateringsRes.data ?? []) as PlantWatering[]
  const annotated = annotatePlants(plants, waterings, today)

  return (
    <div>
      <PageHeader
        back={{ href: '/dashboard', label: 'Dashboard' }}
        title="Plants"
        description={
          <>
            {plants.length} plant{plants.length === 1 ? '' : 's'}. Cleaners see this list under the House (global) room
            on the housekeeping page.
          </>
        }
      />
      <PlantsAdminClient initialPlants={annotated} />
    </div>
  )
}
