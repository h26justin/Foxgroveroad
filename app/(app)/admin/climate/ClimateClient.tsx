'use client'

import { useState } from 'react'
import { Flame, Pencil, Snowflake } from 'lucide-react'
import { Button, Icon, PageHeader } from '@/components/ui'
import type { PlannedAction } from '@/lib/climate'
import type { ClimateRoomRow } from '@/lib/climate-data'
import { fmtTime } from '@/lib/gatherings/logic'
import { Check, Field, FormDialog } from '../../gatherings/FormDialog'
import { saveClimateRoom, saveClimateSettings } from './actions'

type Room = { id: string; name: string; floor: number; climate: ClimateRoomRow | null }
type Settings = { enabled: boolean; heat_start: string; cool_start: string; heat_months: number[]; cool_months: number[]; last_seen_at: string | null }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function when(local: string) {
  const [d, t] = local.split('T')
  return `${new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, ${fmtTime(t)}`
}
function ago(iso: string, nowMs: number) {
  const m = Math.max(0, Math.round((nowMs - Date.parse(iso)) / 60000))
  return m < 2 ? 'just now' : m < 90 ? `${m} minutes ago` : m < 48 * 60 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`
}

export default function ClimateClient({
  settings: s,
  flagOff,
  configured,
  rooms,
  upcoming,
  nowMs,
}: {
  settings: Settings
  flagOff: boolean
  configured: boolean
  rooms: Room[]
  upcoming: (PlannedAction & { done_at: string | null; due: boolean })[]
  nowMs: number
}) {
  const [editing, setEditing] = useState<Room | 'settings' | null>(null)
  const nameOf = new Map(rooms.map((r) => [r.id, r.name]))
  const online = !!s.last_seen_at && nowMs - Date.parse(s.last_seen_at) < 20 * 60000
  const status = flagOff
    ? { pill: 'fg-pill-muted', text: 'Off in Features', body: 'Turn on Room climate under Admin → Features.' }
    : !configured
      ? { pill: 'fg-pill-amber', text: 'Not connected', body: 'Set HOME_ASSISTANT_TOKEN in Vercel, then follow docs/HOME_ASSISTANT.md.' }
      : !s.last_seen_at
        ? { pill: 'fg-pill-amber', text: 'Waiting for Home Assistant', body: 'It hasn’t checked in yet.' }
        : !online
          ? { pill: 'fg-pill-red', text: 'Home Assistant is offline', body: `Last checked in ${ago(s.last_seen_at, nowMs)}. Rooms won’t warm or cool until it’s back.` }
          : s.enabled
            ? { pill: 'fg-pill-green', text: 'On', body: `Home Assistant checked in ${ago(s.last_seen_at, nowMs)}.` }
            : { pill: 'fg-pill-muted', text: 'Connected, switched off', body: 'Nothing will be sent to the rooms until you turn it on.' }

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Room climate"
        description="Gets bedrooms comfortable before guests arrive, using approved bookings and Home Assistant."
        actions={<Button variant="ghost" icon={<Icon icon={Pencil} size={15} />} onClick={() => setEditing('settings')}>Settings</Button>}
      />
      <section className="fg-card p-4 mb-6">
        <span className={`fg-pill ${status.pill}`}>{status.text}</span>
        <p className="text-sm mt-2">{status.body}</p>
        <p className="text-sm mt-2" style={{ color: 'var(--color-muted)' }}>
          Heating starts at {fmtTime(s.heat_start)} the day before check-in. Cooling starts at {fmtTime(s.cool_start)} on the day of check-in. After check-out, heating drops back and cooling turns off. If a guest changes the temperature, it’s left alone.
        </p>
      </section>

      <h2 className="fg-section-label mb-2">Coming up</h2>
      {upcoming.length === 0 ? (
        <p className="text-sm mb-6" style={{ color: 'var(--color-muted)' }}>No approved bookings in the next 60 days for rooms with a heating or cooling device.</p>
      ) : (
        <ul className="fg-card mb-6">
          {upcoming.map((p, i) => (
            <li key={`${p.stay_key}${p.action}`} className="flex items-center gap-3 px-4 py-3 text-sm" style={i ? { borderTop: '1px solid var(--color-border)' } : undefined}>
              <Icon icon={p.action === 'heat' ? Flame : Snowflake} size={18} style={{ color: p.action === 'heat' ? 'var(--color-amber)' : 'var(--color-blue)' }} />
              <span className="flex-1">
                {p.action === 'heat' ? 'Warm' : 'Cool'} {nameOf.get(p.room_id) ?? 'room'} to {p.temperature}°
                <span className="text-xs" style={{ display: 'block', color: 'var(--color-muted)' }}>{when(p.from)}</span>
              </span>
              <span className={`fg-pill ${p.done_at ? 'fg-pill-green' : p.due && s.enabled ? 'fg-pill-amber' : 'fg-pill-muted'}`}>{p.done_at ? 'Done' : !s.enabled ? 'Off' : p.due ? 'Waiting' : 'Scheduled'}</span>
            </li>
          ))}
        </ul>
      )}

      <h2 className="fg-section-label mb-2">Bedrooms</h2>
      <ul className="fg-card">
        {rooms.map((r, i) => {
          const c = r.climate
          const bits = c && [c.heat_entity && `Warm to ${c.heat_temp}°, then ${c.setback_temp}°`, c.cool_entity && `Cool to ${c.cool_temp}°`].filter(Boolean)
          return (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3" style={i ? { borderTop: '1px solid var(--color-border)' } : undefined}>
              <span className="flex-1 min-w-0 text-sm">
                <span className="font-medium">{r.name}</span>
                <span style={{ display: 'block', color: 'var(--color-muted)' }}>{!bits?.length ? 'No device set' : c!.enabled ? bits.join(' · ') : 'Paused'}</span>
              </span>
              {c?.current_temp != null && c.reading_at && (
                <span className="text-sm" title={`Read ${ago(c.reading_at, nowMs)}`}>
                  {Number(c.current_temp)}°{nowMs - Date.parse(c.reading_at) > 60 * 60000 && <span style={{ color: 'var(--color-muted)' }}> (old)</span>}
                </span>
              )}
              <Button variant="subtle" size="sm" iconOnly aria-label={`Edit ${r.name}`} onClick={() => setEditing(r)}><Icon icon={Pencil} size={15} /></Button>
            </li>
          )
        })}
      </ul>

      {editing === 'settings' && (
        <FormDialog title="Room climate settings" save={saveClimateSettings} onClose={() => setEditing(null)}>
          <Check name="enabled" label="Warm and cool rooms automatically" defaultChecked={s.enabled} />
          {([
            { key: 'heat', label: 'Heating starts (day before check-in)', start: s.heat_start, months: s.heat_months, legend: 'Heat in' },
            { key: 'cool', label: 'Cooling starts (day of check-in)', start: s.cool_start, months: s.cool_months, legend: 'Cool in' },
          ] as const).map((k) => (
            <div key={k.key}>
              <Field label={k.label}>{(p) => <input {...p} type="time" name={`${k.key}_start`} required defaultValue={k.start.slice(0, 5)} />}</Field>
              <fieldset className="mt-2">
                <legend className="fg-label">{k.legend}</legend>
                <div className="grid grid-cols-4 gap-x-2">
                  {MONTHS.map((m, i) => (
                    <label key={m} className="flex items-center gap-2 text-sm" style={{ minHeight: 40 }}>
                      <input type="checkbox" name={`${k.key}_months`} value={i + 1} defaultChecked={k.months.includes(i + 1)} style={{ width: 18, height: 18 }} />
                      {m}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          ))}
        </FormDialog>
      )}
      {editing && editing !== 'settings' && (
        <FormDialog title={editing.name} save={(fd) => saveClimateRoom(editing.id, fd)} onClose={() => setEditing(null)}>
          <Check name="enabled" label="Get this room ready automatically" defaultChecked={editing.climate?.enabled ?? true} />
          <Field label="Heating device in Home Assistant" help="Leave blank if there isn’t one. Find it under Settings → Devices & services → Entities.">
            {(p) => <input {...p} name="heat_entity" defaultValue={editing.climate?.heat_entity ?? ''} placeholder="climate.attic_king" autoCapitalize="none" autoCorrect="off" spellCheck={false} />}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Warm to (°C)">{(p) => <input {...p} type="number" step="0.5" min={12} max={25} name="heat_temp" required defaultValue={editing.climate?.heat_temp ?? 20} />}</Field>
            <Field label="After check-out (°C)">{(p) => <input {...p} type="number" step="0.5" min={5} max={22} name="setback_temp" required defaultValue={editing.climate?.setback_temp ?? 16} />}</Field>
          </div>
          <Field label="Air con device in Home Assistant">
            {(p) => <input {...p} name="cool_entity" defaultValue={editing.climate?.cool_entity ?? ''} placeholder="climate.attic_king_ac" autoCapitalize="none" autoCorrect="off" spellCheck={false} />}
          </Field>
          <Field label="Cool to (°C)">{(p) => <input {...p} type="number" step="0.5" min={16} max={28} name="cool_temp" required defaultValue={editing.climate?.cool_temp ?? 21} />}</Field>
        </FormDialog>
      )}
    </div>
  )
}
