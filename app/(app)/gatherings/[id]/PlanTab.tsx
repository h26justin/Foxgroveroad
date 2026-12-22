'use client'

import { useMemo, useState } from 'react'
import { LogIn, LogOut, PackageOpen, Plus, ShoppingBag, Sparkles, Star, Ticket, Utensils, type LucideIcon } from 'lucide-react'
import { Button, Icon } from '@/components/ui'
import { atHouse, attendees, daysInclusive, fmtTime, isAround, leaveHouse, mealCount } from '@/lib/gatherings/logic'
import type { GatheringItem } from '@/lib/types/gatherings'
import type { TabProps } from './GatheringClient'
import ItemDialog from './ItemDialog'

const ICONS: Record<GatheringItem['kind'], LucideIcon> = { meal: Utensils, outing: Ticket, delivery: PackageOpen, collection: ShoppingBag, other: Star }

type Row = { key: string; time: string | null; icon: LucideIcon; tone: string; text: string; sub: (string | null)[]; who: string[]; item?: GatheringItem }

export default function PlanTab({ data, canEdit, today }: TabProps) {
  const { gathering: g, guests, items, tasks, rooms } = data
  const [person, setPerson] = useState<string | null>(null)
  const [dialog, setDialog] = useState<{ item: GatheringItem | null; day?: string } | null>(null)
  const coming = guests.filter((x) => x.rsvp !== 'no')

  const days = useMemo(() => {
    const active = guests.filter((x) => x.rsvp !== 'no')
    return daysInclusive(g.starts_on, g.ends_on).map((day) => {
      const rows: Row[] = []
      for (const x of active) {
        const a = atHouse(x)
        if (a?.day === day)
          rows.push({
            key: `a${x.id}`, time: a.time, icon: LogIn, tone: 'var(--color-green)', text: `${x.name} arrives`, who: [x.id],
            sub: [x.arrives_by_flight && x.arrives_time ? `Lands ${fmtTime(x.arrives_time)}` : null, x.arrives_detail, x.staying === 'house' ? rooms[x.id] ?? null : x.staying === 'offsite' ? x.offsite_place : null],
          })
        const l = leaveHouse(x)
        if (l?.day === day)
          rows.push({
            key: `l${x.id}`, time: l.time, icon: LogOut, tone: 'var(--color-blue)', text: `${x.name} leaves`, who: [x.id],
            sub: [x.leaves_by_flight && x.leaves_time ? `Flight ${fmtTime(x.leaves_time)}` : null, x.leaves_detail, x.needs_taxi ? 'Needs a taxi' : null],
          })
      }
      for (const it of items.filter((i) => i.day === day)) {
        const at = attendees(it, active)
        const meal = it.kind === 'meal' ? mealCount(it, active) : null
        rows.push({
          key: it.id, time: it.at_time, icon: ICONS[it.kind], tone: 'var(--color-gold-text)', text: it.title, item: it, who: at.map((x) => x.id),
          sub: [it.details, meal ? `For ${meal.covers}` : null, it.attendee_ids ? at.map((x) => x.name).join(', ') || 'Hosts only' : null],
        })
      }
      rows.sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
      return { day, rows, here: active.filter((x) => isAround(x, day)), staff: tasks.filter((t) => t.list === 'staff' && t.due_on === day) }
    })
  }, [g, guests, items, tasks, rooms])

  return (
    <div>
      {coming.length > 0 && (
        <div className="fg-chip-strip mb-3" role="group" aria-label="Show one person’s days">
          {[{ id: null as string | null, name: 'Everyone' }, ...coming].map((x) => (
            <button key={x.id ?? 'all'} type="button" className={`fg-chip ${person === x.id ? 'fg-chip-active' : ''}`} style={{ flex: 'none' }} aria-pressed={person === x.id} onClick={() => setPerson(x.id)}>
              {x.name}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {days
          .filter((d) => !person || d.here.some((x) => x.id === person))
          .map(({ day, rows, here, staff }) => {
            const shown = person ? rows.filter((r) => r.who.includes(person)) : rows
            const d = new Date(day + 'T00:00:00')
            return (
              <section key={day} className="fg-card p-4" style={day === today ? { borderColor: 'var(--color-gold)', borderWidth: 2 } : undefined}>
                <div className="flex items-baseline justify-between gap-2 mb-1">
                  <h2 className="text-lg">
                    {d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}
                    {day === today && <span className="fg-pill fg-pill-gold text-xs" style={{ marginLeft: 8 }}>Today</span>}
                  </h2>
                  {canEdit && (
                    <Button variant="subtle" size="sm" iconOnly aria-label={`Add to ${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`} onClick={() => setDialog({ item: null, day })}>
                      <Icon icon={Plus} size={16} />
                    </Button>
                  )}
                </div>
                {!person && here.length > 0 && (
                  <p className="text-xs mb-2" style={{ color: 'var(--color-muted)' }}>
                    With us ({here.length}): {here.map((x) => x.name + (x.rsvp === 'yes' ? '' : ' (TBC)')).join(', ')}
                  </p>
                )}
                {shown.length === 0 && <p className="text-sm" style={{ color: 'var(--color-muted)' }}>Nothing planned.</p>}
                <ul>
                  {shown.map((r) => {
                    const sub = r.sub.filter(Boolean).join(' · ')
                    const body = (
                      <>
                        <span className="text-sm" style={{ width: 62, flex: 'none', color: 'var(--color-muted)' }}>{fmtTime(r.time)}</span>
                        <Icon icon={r.icon} size={16} style={{ color: r.tone, flex: 'none', marginTop: 3 }} />
                        <span className="min-w-0 text-sm">
                          {r.text}
                          {sub && <span className="text-xs" style={{ display: 'block', color: 'var(--color-muted)', whiteSpace: 'pre-line' }}>{sub}</span>}
                        </span>
                      </>
                    )
                    return (
                      <li key={r.key} style={{ borderTop: '1px solid var(--color-border)' }}>
                        {canEdit && r.item ? (
                          <button type="button" className="flex gap-2 items-start py-2 w-full text-left" style={{ cursor: 'pointer' }} onClick={() => setDialog({ item: r.item! })}>
                            {body}
                          </button>
                        ) : (
                          <div className="flex gap-2 items-start py-2">{body}</div>
                        )}
                      </li>
                    )
                  })}
                </ul>
                {!person && staff.length > 0 && (
                  <div className="mt-2 text-xs flex gap-2" style={{ color: 'var(--color-muted)' }}>
                    <Icon icon={Sparkles} size={14} style={{ flex: 'none', marginTop: 2 }} />
                    <span>Housekeeping: {staff.map((t) => (t.done_at ? `${t.title} (done)` : t.title)).join('; ')}</span>
                  </div>
                )}
              </section>
            )
          })}
      </div>
      {dialog && <ItemDialog data={data} item={dialog.item} day={dialog.day} defaultKind="outing" onClose={() => setDialog(null)} />}
    </div>
  )
}
