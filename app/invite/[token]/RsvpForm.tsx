'use client'

import { useActionState, useState, type FormEvent } from 'react'
import { startTransition } from 'react'
import { Button } from '@/components/ui'
import type { GatheringGuest } from '@/lib/types/gatherings'
import { submitRsvp, type RsvpState } from './actions'

type Props = Pick<
  GatheringGuest,
  'rsvp' | 'diet' | 'arrives_on' | 'arrives_time' | 'arrives_by_flight' | 'arrives_detail' | 'leaves_on' | 'leaves_time' | 'leaves_by_flight' | 'leaves_detail' | 'needs_taxi'
>

const OPTIONS = [
  { key: 'yes', label: 'I’ll be there' },
  { key: 'maybe', label: 'Not sure yet' },
  { key: 'no', label: 'Can’t make it' },
] as const

export default function RsvpForm({ token, guest }: { token: string; guest: Props }) {
  const [state, action, pending] = useActionState<RsvpState, FormData>(submitRsvp.bind(null, token), {})
  const [rsvp, setRsvp] = useState(guest.rsvp)

  // Submit by hand so React doesn't reset the fields after the action.
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    startTransition(() => action(fd))
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset>
        <legend className="fg-label">Can you come?</legend>
        <div className="flex flex-wrap gap-2">
          {OPTIONS.map((o) => (
            <label key={o.key} className={`fg-chip ${rsvp === o.key ? 'fg-chip-active' : ''}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44 }}>
              <input type="radio" name="rsvp" value={o.key} checked={rsvp === o.key} onChange={() => setRsvp(o.key)} />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div hidden={rsvp === 'no'} className="space-y-4">
        <div>
          <label className="fg-label" htmlFor="diet">Anything you don’t eat, or allergies?</label>
          <input id="diet" name="diet" className="fg-input" maxLength={500} defaultValue={guest.diet ?? ''} />
        </div>
        {(['arrives', 'leaves'] as const).map((k) => (
          <fieldset key={k}>
            <legend className="fg-label">{k === 'arrives' ? 'When do you arrive?' : 'When do you leave?'}</legend>
            <div className="grid grid-cols-2 gap-3">
              <input className="fg-input" type="date" name={`${k}_on`} aria-label={k === 'arrives' ? 'Arrival date' : 'Leaving date'} defaultValue={guest[`${k}_on`] ?? ''} />
              <input className="fg-input" type="time" name={`${k}_time`} aria-label={k === 'arrives' ? 'Arrival time' : 'Leaving time'} defaultValue={guest[`${k}_time`]?.slice(0, 5) ?? ''} />
            </div>
            <label className="flex items-center gap-2 text-sm" style={{ minHeight: 44 }}>
              <input type="checkbox" name={`${k}_by_flight`} defaultChecked={guest[`${k}_by_flight`]} style={{ width: 18, height: 18 }} />
              {k === 'arrives' ? 'That’s when my flight lands' : 'That’s when my flight takes off'}
            </label>
            <input className="fg-input" name={`${k}_detail`} maxLength={200} aria-label="Flight or train details" placeholder="Flight or train details" defaultValue={guest[`${k}_detail`] ?? ''} />
          </fieldset>
        ))}
        <label className="flex items-center gap-2 text-sm" style={{ minHeight: 44 }}>
          <input type="checkbox" name="needs_taxi" defaultChecked={guest.needs_taxi} style={{ width: 18, height: 18 }} />
          I’d like help booking a taxi
        </label>
      </div>
      <div aria-live="polite">
        {state.error && <div className="fg-msg-error">{state.error}</div>}
        {state.ok && !pending && <div className="fg-msg-success">Saved, thank you. You can come back and change this any time.</div>}
      </div>
      <Button type="submit" block loading={pending}>
        Send reply
      </Button>
    </form>
  )
}
