'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChefHat, Copy, PartyPopper, Plus, UtensilsCrossed } from 'lucide-react'
import { Button, EmptyState, Icon, PageHeader } from '@/components/ui'
import { formatDate, formatDateShort } from '@/lib/dates'
import type { Gathering } from '@/lib/types/gatherings'
import { copyGathering, saveGathering } from './actions'
import { Check, Field, FormDialog } from './FormDialog'

export default function GatheringsList({
  gatherings,
  canEdit,
  today,
  loadError,
}: {
  gatherings: Gathering[]
  canEdit: boolean
  today: string
  loadError: string | null
}) {
  const router = useRouter()
  const [creating, setCreating] = useState(false)
  const [copying, setCopying] = useState<Gathering | null>(null)
  const current = gatherings.filter((g) => g.ends_on >= today).reverse()
  const past = gatherings.filter((g) => g.ends_on < today)
  const open = (r: { id?: string }) => r.id && router.push(`/gatherings/${r.id}`)

  return (
    <div>
      <PageHeader
        title="Gatherings"
        description="Christmas, birthdays and big weekends: who’s coming, what’s happening, what we’re eating."
        actions={
          <>
            <Button href="/gatherings/recipes" variant="ghost" icon={<Icon icon={ChefHat} size={16} />}>
              Recipes
            </Button>
            <Button href="/gatherings/tableware" variant="ghost" icon={<Icon icon={UtensilsCrossed} size={16} />}>
              Tableware
            </Button>
            {canEdit && (
              <Button variant="gold" icon={<Icon icon={Plus} size={16} />} onClick={() => setCreating(true)}>
                New gathering
              </Button>
            )}
          </>
        }
      />
      {loadError && <div className="fg-msg-error mb-4">{loadError}</div>}
      {gatherings.length === 0 && !loadError && (
        <EmptyState
          icon={PartyPopper}
          title="No gatherings yet"
          body={canEdit ? 'Create one for your next occasion. People with approved bookings can be added in one tap.' : 'Plans will show here once they’re created.'}
        />
      )}
      {[
        { title: 'Now and coming up', rows: current },
        { title: 'Past', rows: past },
      ].map(
        (s) =>
          s.rows.length > 0 && (
            <section key={s.title} className="mb-8">
              <h2 className="fg-section-label mb-2">{s.title}</h2>
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {s.rows.map((g) => (
                  <li key={g.id} className="fg-card p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`/gatherings/${g.id}`} className="text-lg" style={{ fontFamily: 'var(--font-serif)', fontWeight: 700 }}>
                        {g.name}
                      </Link>
                      <div className="text-sm mt-1" style={{ color: 'var(--color-muted)' }}>
                        {formatDateShort(g.starts_on)} to {formatDate(g.ends_on)}
                      </div>
                    </div>
                    {canEdit && (
                      <Button variant="subtle" size="sm" icon={<Icon icon={Copy} size={14} />} onClick={() => setCopying(g)} aria-label={`Copy ${g.name}`}>
                        Copy
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}

      {creating && (
        <FormDialog title="New gathering" save={(fd) => saveGathering(null, fd)} saved="Gathering created" onClose={() => setCreating(false)} onSaved={open}>
          <GatheringFields />
        </FormDialog>
      )}
      {copying && (
        <FormDialog title={`Copy ${copying.name}`} save={(fd) => copyGathering(copying.id, fd)} saved="Copied" onClose={() => setCopying(null)} onSaved={open}>
          <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
            The day plan, table settings, recipes and lists move to the new dates, with everything un-ticked. The original isn’t changed.
          </p>
          <Field label="Name">{(p) => <input {...p} name="name" required maxLength={120} placeholder="Christmas 2027" />}</Field>
          <Field label="First day">{(p) => <input {...p} type="date" name="starts_on" required />}</Field>
          <Check name="with_guests" label="Bring the guest list too (RSVPs and travel are cleared)" defaultChecked />
        </FormDialog>
      )}
    </div>
  )
}

export function GatheringFields({ gathering }: { gathering?: Gathering }) {
  return (
    <>
      <Field label="Name">{(p) => <input {...p} name="name" required maxLength={120} defaultValue={gathering?.name} placeholder="Easter weekend" />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="First day">{(p) => <input {...p} type="date" name="starts_on" required defaultValue={gathering?.starts_on} />}</Field>
        <Field label="Last day">{(p) => <input {...p} type="date" name="ends_on" required defaultValue={gathering?.ends_on} />}</Field>
      </div>
      <Field label="Notes">{(p) => <textarea {...p} name="description" rows={3} maxLength={1000} defaultValue={gathering?.description ?? ''} />}</Field>
      <Check name="guest_visible" label="Guests can see the plan on their arrival or invite link" defaultChecked={gathering?.guest_visible} />
    </>
  )
}
