'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireRole } from '@/lib/auth'
import { logAdminAction } from '@/lib/audit'
import { createClient } from '@/lib/supabase/server'

type Result = { ok?: true; error?: string }
const time = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Pick a time')
const month = z.coerce.number().int().min(1).max(12)
const temp = (label: string, min: number, max: number) => z.coerce.number({ error: `${label} must be a number` }).min(min, `${label} must be at least ${min}°`).max(max, `${label} can’t be above ${max}°`)
const entity = z
  .string()
  .trim()
  .toLowerCase()
  .transform((v) => v || null)
  .refine((v) => v === null || /^climate\.[a-z0-9_]+$/.test(v), 'Home Assistant names look like climate.attic_king')

export async function saveClimateSettings(fd: FormData): Promise<Result> {
  const profile = await requireRole(['admin'])
  const p = z
    .object({ enabled: z.boolean(), heat_start: time, cool_start: time, heat_months: z.array(month), cool_months: z.array(month) })
    .safeParse({
      enabled: fd.get('enabled') === 'on',
      heat_start: fd.get('heat_start'),
      cool_start: fd.get('cool_start'),
      heat_months: fd.getAll('heat_months'),
      cool_months: fd.getAll('cool_months'),
    })
  if (!p.success) return { error: p.error.issues[0].message }
  const supabase = await createClient()
  const { error } = await supabase.from('climate_settings').update({ ...p.data, updated_at: new Date().toISOString() }).eq('id', 'singleton')
  if (error) return { error: error.message }
  await logAdminAction({ actorId: profile.id, action: 'climate.settings', payload: p.data })
  revalidatePath('/admin/climate')
  return { ok: true }
}

export async function saveClimateRoom(roomId: string, fd: FormData): Promise<Result> {
  await requireRole(['admin'])
  if (!z.string().uuid().safeParse(roomId).success) return { error: 'Invalid room' }
  const p = z
    .object({
      enabled: z.boolean(),
      heat_entity: entity,
      heat_temp: temp('Heating', 12, 25),
      setback_temp: temp('After check-out', 5, 22),
      cool_entity: entity,
      cool_temp: temp('Cooling', 16, 28),
    })
    .refine((v) => v.setback_temp <= v.heat_temp, 'After check-out should be no warmer than the arrival temperature')
    .refine((v) => !v.heat_entity || v.heat_entity !== v.cool_entity || v.cool_temp > v.heat_temp, 'With one device doing both, cooling must be set above heating')
    .safeParse({
      enabled: fd.get('enabled') === 'on',
      heat_entity: fd.get('heat_entity') ?? '',
      heat_temp: fd.get('heat_temp'),
      setback_temp: fd.get('setback_temp'),
      cool_entity: fd.get('cool_entity') ?? '',
      cool_temp: fd.get('cool_temp'),
    })
  if (!p.success) return { error: p.error.issues[0].message }
  const supabase = await createClient()
  const { error } = await supabase.from('climate_rooms').upsert({ room_id: roomId, ...p.data, updated_at: new Date().toISOString() })
  if (error) return { error: error.message }
  revalidatePath('/admin/climate')
  return { ok: true }
}
