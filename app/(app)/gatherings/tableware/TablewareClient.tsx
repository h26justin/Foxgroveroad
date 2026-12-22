'use client'

import { useState } from 'react'
import { Pencil, Plus, UtensilsCrossed } from 'lucide-react'
import { Button, EmptyState, Icon, PageHeader } from '@/components/ui'
import type { Tableware } from '@/lib/types/gatherings'
import { deleteTableware, saveTableware } from '../actions'
import { Field, FormDialog } from '../FormDialog'

export default function TablewareClient({ rows, canEdit, loadError }: { rows: Tableware[]; canEdit: boolean; loadError: string | null }) {
  const [editing, setEditing] = useState<Tableware | 'new' | null>(null)
  const item = editing === 'new' ? null : editing
  const groups = [...new Set(rows.map((r) => r.category ?? 'Other'))]
  return (
    <div className="max-w-3xl">
      <PageHeader
        back={{ href: '/gatherings', label: 'Gatherings' }}
        title="Tableware"
        description="What we own, so each meal can say what to lay and what we’re short of."
        actions={canEdit ? <Button variant="gold" icon={<Icon icon={Plus} size={16} />} onClick={() => setEditing('new')}>Add item</Button> : undefined}
      />
      {loadError && <div className="fg-msg-error mb-4">{loadError}</div>}
      {rows.length === 0 && !loadError && <EmptyState icon={UtensilsCrossed} title="Nothing listed yet" body="Add plates, glasses, cutlery, linen and chairs." />}
      {groups.map((g) => (
        <section key={g} className="mb-6">
          <h2 className="fg-section-label mb-2">{g}</h2>
          <ul className="fg-card">
            {rows.filter((r) => (r.category ?? 'Other') === g).map((r, i) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-2" style={i ? { borderTop: '1px solid var(--color-border)' } : undefined}>
                <strong style={{ width: 44 }}>{r.quantity}</strong>
                <span className="flex-1 min-w-0 text-sm">
                  {r.name}
                  {(r.location || r.notes) && <span className="text-xs" style={{ display: 'block', color: 'var(--color-muted)' }}>{[r.location, r.notes].filter(Boolean).join(' · ')}</span>}
                </span>
                {canEdit && (
                  <Button variant="subtle" size="sm" iconOnly aria-label={`Edit ${r.name}`} onClick={() => setEditing(r)}>
                    <Icon icon={Pencil} size={15} />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {editing && (
        <FormDialog
          title={item ? `Edit ${item.name}` : 'Add tableware'}
          save={(fd) => saveTableware(item?.id ?? null, fd)}
          remove={item ? { label: `Delete ${item.name}?`, body: 'It also comes off every table plan that uses it.', run: () => deleteTableware(item.id) } : undefined}
          onClose={() => setEditing(null)}
        >
          <Field label="Name">{(p) => <input {...p} name="name" required maxLength={120} defaultValue={item?.name} placeholder="Dinner plate, 26cm" />}</Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="How many">{(p) => <input {...p} type="number" min={0} name="quantity" required defaultValue={item?.quantity ?? ''} />}</Field>
            <Field label="Type">{(p) => <input {...p} name="category" maxLength={60} defaultValue={item?.category ?? ''} placeholder="Plates" />}</Field>
          </div>
          <Field label="Where it’s kept">{(p) => <input {...p} name="location" maxLength={120} defaultValue={item?.location ?? ''} />}</Field>
          <Field label="Notes">{(p) => <input {...p} name="notes" maxLength={500} defaultValue={item?.notes ?? ''} />}</Field>
        </FormDialog>
      )}
    </div>
  )
}
