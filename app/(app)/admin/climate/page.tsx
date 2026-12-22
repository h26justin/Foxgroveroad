import type { Metadata } from 'next'
import { Thermometer } from 'lucide-react'
import { requireAdmin } from '@/lib/auth'
import { loadClimate } from '@/lib/climate-data'
import { isFeatureEnabled } from '@/lib/feature-flags'
import { createClient } from '@/lib/supabase/server'
import { EmptyState, PageHeader } from '@/components/ui'
import SchemaHint from '../../SchemaHint'
import ClimateClient from './ClimateClient'

export const metadata: Metadata = { title: 'Room climate' }

export default async function ClimatePage() {
  await requireAdmin()
  const supabase = await createClient()
  const [c, rooms, flag] = await Promise.all([
    loadClimate(supabase),
    supabase.from('rooms').select('id, name, floor').eq('room_type', 'bedroom').order('floor', { ascending: false }).order('name'),
    isFeatureEnabled('climate'),
  ])
  if (!c.ok) {
    return (
      <div>
        <PageHeader title="Room climate" />
        <SchemaHint show={c.missing} feature="Room climate" file="db/12_gatherings.sql" />
        <EmptyState icon={Thermometer} title="Room climate isn’t available" body={c.missing ? 'It will appear once the database has been updated.' : 'The settings couldn’t be loaded. Try again in a moment.'} />
      </div>
    )
  }
  const done = new Map(c.log.map((l) => [l.command_id, l.done_at]))
  return (
    <ClimateClient
      settings={c.settings}
      flagOff={!flag}
      configured={(process.env.HOME_ASSISTANT_TOKEN ?? '').length >= 32}
      rooms={((rooms.data ?? []) as { id: string; name: string; floor: number }[]).map((r) => ({ ...r, climate: c.rooms.find((x) => x.room_id === r.id) ?? null }))}
      upcoming={c.planned
        .sort((a, b) => a.from.localeCompare(b.from))
        .slice(0, 20)
        .map((p) => ({ ...p, done_at: done.get(`${p.stay_key}:${p.action}`) ?? null, due: p.from <= c.now }))}
      nowMs={new Date().getTime()}
    />
  )
}
