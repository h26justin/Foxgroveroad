'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Baby, CalendarPlus, Car, Link2, Pencil, Plus, Users } from 'lucide-react'
import { Button, EmptyState, Icon, useToast } from '@/components/ui'
import { formatDateShort } from '@/lib/dates'
import { atHouse, fmtTime, leaveHouse } from '@/lib/gatherings/logic'
import type { GatheringGuest, Rsvp } from '@/lib/types/gatherings'
import { addGuestsFromBookings, createInvite, deleteGuest, saveGuest } from '../actions'
import { Check, Field, FormDialog } from '../FormDialog'
import type { TabProps } from './GatheringClient'

const RSVP: Record<Rsvp, { label: string; pill: string }> = {
  yes: { label: 'Coming', pill: 'fg-pill-green' },
  maybe: { label: 'Maybe', pill: 'fg-pill-amber' },
  invited: { label: 'No reply yet', pill: 'fg-pill-muted' },
  no: { label: 'Not coming', pill: 'fg-pill-red' },
}
const ORDER: Rsvp[] = ['yes', 'maybe', 'invited', 'no']

const when = (x: { day: string; time: string | null } | null) => (x ? `${formatDateShort(x.day)}${x.time ? `, ${fmtTime(x.time)}` : ''}` : null)

export default function GuestsTab({ data, canEdit }: TabProps) {
  const { gathering: g, guests, rooms } = data
  const router = useRouter()
  const toast = useToast()
  const [editing, setEditing] = useState<GatheringGuest | 'new' | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const taxis = guests.filter((x) => x.needs_taxi && x.rsvp !== 'no').length

  async function fromBookings() {
    setBusy('bookings')
    const r = await addGuestsFromBookings(g.id).catch(() => ({ error: 'Couldn’t reach the server', added: 0 }))
    setBusy(null)
    if (r.error) return toast.error(r.error)
    toast.success(r.added ? `Added ${r.added} from bookings` : 'Everyone with an approved booking is already here')
    router.refresh()
  }

  async function invite(x: GatheringGuest) {
    setBusy(x.id)
    const r = await createInvite(x.id).catch(() => ({ error: 'Couldn’t reach the server', token: undefined }))
    setBusy(null)
    if (!r.token) return toast.error(r.error ?? 'Couldn’t create the link')
    const url = `${window.location.origin}/invite/${r.token}`
    try {
      await navigator.clipboard.writeText(url)
      toast.success(`${x.name}’s invite link copied`)
    } catch {
      window.prompt('Copy this link', url)
    }
    router.refresh()
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {ORDER.map((r) => (
          <span key={r} className={`fg-pill ${RSVP[r].pill}`}>
            {guests.filter((x) => x.rsvp === r).length} {RSVP[r].label.toLowerCase()}
          </span>
        ))}
        {taxis > 0 && <span className="fg-pill fg-pill-blue">{taxis} need a taxi</span>}
        {canEdit && (
          <span className="flex flex-wrap gap-2" style={{ marginLeft: 'auto' }}>
            <Button variant="ghost" size="sm" loading={busy === 'bookings'} icon={<Icon icon={CalendarPlus} size={15} />} onClick={fromBookings}>
              Add from bookings
            </Button>
            <Button variant="gold" size="sm" icon={<Icon icon={Plus} size={15} />} onClick={() => setEditing('new')}>
              Add guest
            </Button>
          </span>
        )}
      </div>

      {guests.length === 0 ? (
        <EmptyState icon={Users} title="No guests yet" body={canEdit ? 'Pull in everyone with an approved booking for these dates, or add people one at a time.' : undefined} />
      ) : (
        ORDER.map((status) => {
          const rows = guests.filter((x) => x.rsvp === status)
          if (!rows.length) return null
          return (
            <section key={status} className="mb-6">
              <h2 className="fg-section-label mb-2">{RSVP[status].label}</h2>
              <ul className="space-y-2">
                {rows.map((x) => {
                  const a = when(atHouse(x))
                  const l = when(leaveHouse(x))
                  const place = x.staying === 'day' ? 'Not staying over' : x.staying === 'offsite' ? `Staying at ${x.offsite_place ?? 'a hotel'}` : rooms[x.id] ?? 'Room not set'
                  return (
                    <li key={x.id} className="fg-card p-3 flex items-start gap-3 flex-wrap">
                      <div className="flex-1 min-w-0" style={{ flexBasis: 220 }}>
                        <div className="font-medium flex items-center gap-2">
                          {x.name}
                          {x.is_child && <Icon icon={Baby} size={15} aria-label="Child" />}
                          {x.needs_taxi && <Icon icon={Car} size={15} aria-label="Needs a taxi" />}
                        </div>
                        <div className="text-sm mt-1" style={{ color: 'var(--color-muted)' }}>
                          {place}
                          {(a || l) && <> · {a ? `At the house ${a}` : 'Arrival not set'}{l && ` · Leaves ${l}`}</>}
                        </div>
                        {(x.arrives_detail || x.leaves_detail) && (
                          <div className="text-xs mt-1" style={{ color: 'var(--color-muted)' }}>
                            {[x.arrives_detail && `In: ${x.arrives_detail}`, x.leaves_detail && `Out: ${x.leaves_detail}`].filter(Boolean).join(' · ')}
                          </div>
                        )}
                        {x.diet && <div className="text-sm mt-1" style={{ color: 'var(--color-amber)' }}>{x.diet}</div>}
                        {x.notes && <div className="text-sm mt-1">{x.notes}</div>}
                      </div>
                      {canEdit && (
                        <div className="flex gap-1">
                          <Button variant="subtle" size="sm" loading={busy === x.id} icon={<Icon icon={Link2} size={15} />} onClick={() => invite(x)} aria-label={`Copy invite link for ${x.name}`}>
                            Invite link
                          </Button>
                          <Button variant="subtle" size="sm" iconOnly aria-label={`Edit ${x.name}`} onClick={() => setEditing(x)}>
                            <Icon icon={Pencil} size={15} />
                          </Button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })
      )}
      {editing && <GuestDialog gatheringId={g.id} guest={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function GuestDialog({ gatheringId, guest, onClose }: { gatheringId: string; guest: GatheringGuest | null; onClose: () => void }) {
  const [staying, setStaying] = useState(guest?.staying ?? 'house')
  return (
    <FormDialog
      size="lg"
      title={guest ? `Edit ${guest.name}` : 'Add guest'}
      save={(fd) => saveGuest(gatheringId, guest?.id ?? null, fd)}
      remove={guest ? { label: `Remove ${guest.name}?`, body: 'Their invite link will stop working. Any house booking is kept.', run: () => deleteGuest(guest.id) } : undefined}
      onClose={onClose}
    >
      <Field label="Name">{(p) => <input {...p} name="name" required maxLength={120} defaultValue={guest?.name} />}</Field>
      <Check name="is_child" label="Child" defaultChecked={guest?.is_child} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="RSVP">
          {(p) => (
            <select {...p} name="rsvp" defaultValue={guest?.rsvp ?? 'invited'}>
              {ORDER.map((r) => (
                <option key={r} value={r}>{RSVP[r].label}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Staying">
          {(p) => (
            <select {...p} name="staying" value={staying} onChange={(e) => setStaying(e.target.value as typeof staying)}>
              <option value="house">At the house</option>
              <option value="offsite">Somewhere else</option>
              <option value="day">Not staying over</option>
            </select>
          )}
        </Field>
      </div>
      {staying === 'offsite' && <Field label="Where?">{(p) => <input {...p} name="offsite_place" maxLength={200} defaultValue={guest?.offsite_place ?? ''} placeholder="Hotel and room" />}</Field>}
      <Field label="Diet and allergies">{(p) => <input {...p} name="diet" maxLength={500} defaultValue={guest?.diet ?? ''} placeholder="Gluten free, no meat" />}</Field>
      <TravelFields guest={guest} />
      <Check name="needs_taxi" label="Needs a taxi" defaultChecked={guest?.needs_taxi} />
      <Field label="Notes" help="Seen by hosts and housekeeping, not by guests.">{(p) => <textarea {...p} name="notes" rows={2} maxLength={1000} defaultValue={guest?.notes ?? ''} />}</Field>
    </FormDialog>
  )
}

function TravelFields({ guest }: { guest: GatheringGuest | null }) {
  return (
    <>
      {(['arrives', 'leaves'] as const).map((k) => (
        <fieldset key={k} className="fg-card p-3 space-y-2">
          <legend className="text-sm font-medium px-1">{k === 'arrives' ? 'Arriving' : 'Leaving'}</legend>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date">{(p) => <input {...p} type="date" name={`${k}_on`} defaultValue={guest?.[`${k}_on`] ?? ''} />}</Field>
            <Field label="Time">{(p) => <input {...p} type="time" name={`${k}_time`} defaultValue={guest?.[`${k}_time`]?.slice(0, 5) ?? ''} />}</Field>
          </div>
          <Check
            name={`${k}_by_flight`}
            label={k === 'arrives' ? 'That’s the landing time (adds 2h15 to get home)' : 'That’s the take-off time (leaves home 3h30 before)'}
            defaultChecked={guest?.[`${k}_by_flight`]}
          />
          <Field label="Flight, train or other details">{(p) => <input {...p} name={`${k}_detail`} maxLength={200} defaultValue={guest?.[`${k}_detail`] ?? ''} />}</Field>
        </fieldset>
      ))}
    </>
  )
}
