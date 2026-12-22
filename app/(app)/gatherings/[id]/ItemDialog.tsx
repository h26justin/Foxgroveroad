'use client'

import { useState } from 'react'
import type { GatheringData } from '@/lib/gatherings/data'
import type { GatheringItem, ItemKind } from '@/lib/types/gatherings'
import { deleteItem, saveItem } from '../actions'
import { Check, Field, FormDialog } from '../FormDialog'

export const KINDS: { key: ItemKind; label: string }[] = [
  { key: 'meal', label: 'Meal' },
  { key: 'outing', label: 'Outing' },
  { key: 'delivery', label: 'Delivery' },
  { key: 'collection', label: 'Collection' },
  { key: 'other', label: 'Other' },
]

export default function ItemDialog({
  data,
  item,
  day,
  defaultKind = 'meal',
  onClose,
}: {
  data: GatheringData
  item: GatheringItem | null
  day?: string
  defaultKind?: ItemKind
  onClose: () => void
}) {
  const g = data.gathering
  const [kind, setKind] = useState<ItemKind>(item?.kind ?? defaultKind)
  const [who, setWho] = useState<'all' | 'some'>(item?.attendee_ids ? 'some' : 'all')
  const ware = new Map(data.settings.filter((s) => s.item_id === item?.id).map((s) => [s.tableware_id, s]))
  const recipes = new Set(data.itemRecipes.filter((r) => r.item_id === item?.id).map((r) => r.recipe_id))

  return (
    <FormDialog
      size="lg"
      title={item ? 'Edit item' : 'Add to the plan'}
      save={(fd) => saveItem(g.id, item?.id ?? null, fd)}
      remove={item ? { label: `Delete ${item.title}?`, run: () => deleteItem(item.id) } : undefined}
      onClose={onClose}
    >
      <Field label="What is it?">
        {(p) => (
          <select {...p} name="kind" value={kind} onChange={(e) => setKind(e.target.value as ItemKind)}>
            {KINDS.map((k) => (
              <option key={k.key} value={k.key}>
                {k.label}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Title">{(p) => <input {...p} name="title" required maxLength={200} defaultValue={item?.title} placeholder={kind === 'meal' ? 'Christmas lunch' : 'The Snowman'} />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Day">{(p) => <input {...p} type="date" name="day" required min={g.starts_on} max={g.ends_on} defaultValue={item?.day ?? day ?? g.starts_on} />}</Field>
        <Field label={kind === 'meal' ? 'Serving time' : 'Time'}>{(p) => <input {...p} type="time" name="at_time" defaultValue={item?.at_time?.slice(0, 5) ?? ''} />}</Field>
      </div>
      <Field label={kind === 'meal' ? 'Menu' : 'Details'}>{(p) => <textarea {...p} name="details" rows={3} maxLength={2000} defaultValue={item?.details ?? ''} />}</Field>
      <Check name="guest_visible" label="Show on guests’ plan" defaultChecked={item?.guest_visible ?? (kind === 'meal' || kind === 'outing')} />

      <Field label="Who’s it for?">
        {(p) => (
          <select {...p} name="who" value={who} onChange={(e) => setWho(e.target.value as 'all' | 'some')}>
            <option value="all">Everyone who’s here</option>
            <option value="some">Only the people I choose</option>
          </select>
        )}
      </Field>
      {who === 'some' && (
        <fieldset className="grid grid-cols-2 gap-x-3">
          <legend className="fg-sr-only">Guests</legend>
          {data.guests.length === 0 && <p className="text-sm">Add guests first.</p>}
          {data.guests.map((x) => (
            <label key={x.id} className="flex items-center gap-2 text-sm" style={{ minHeight: 40 }}>
              <input type="checkbox" name="attendee" value={x.id} defaultChecked={item?.attendee_ids?.includes(x.id)} style={{ width: 18, height: 18 }} />
              {x.name}
            </label>
          ))}
        </fieldset>
      )}

      {kind === 'meal' ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Hosts eating" help="Added to the guest count">{(p) => <input {...p} type="number" name="hosts_eating" min={0} max={50} defaultValue={item?.hosts_eating ?? 2} />}</Field>
            <Field label="Places (optional)" help="Overrides the count">{(p) => <input {...p} type="number" name="covers" min={0} max={500} defaultValue={item?.covers ?? ''} />}</Field>
          </div>
          <h3 className="fg-section-label" style={{ marginTop: 16 }}>
            The table
          </h3>
          <Field label="Lay the table by">{(p) => <input {...p} type="time" name="lay_by" defaultValue={item?.lay_by?.slice(0, 5) ?? ''} />}</Field>
          <Field label="Table notes">{(p) => <textarea {...p} name="table_notes" rows={2} maxLength={1000} defaultValue={item?.table_notes ?? ''} placeholder="White cloth, Partridge crackers, candles down the middle" />}</Field>
          {data.tableware.length > 0 ? (
            <fieldset>
              <legend className="fg-label">Lay with</legend>
              <ul>
                {data.tableware.map((t) => {
                  const s = ware.get(t.id)
                  return (
                    <li key={t.id} className="flex items-center gap-2 text-sm" style={{ borderBottom: '1px solid var(--color-border)', minHeight: 48 }}>
                      <label className="flex items-center gap-2 flex-1 min-w-0">
                        <input type="checkbox" name="ware" value={t.id} defaultChecked={!!s} style={{ width: 18, height: 18, flex: 'none' }} />
                        <span>
                          {t.name} <span style={{ color: 'var(--color-muted)' }}>({t.quantity})</span>
                        </span>
                      </label>
                      <input className="fg-input" style={{ width: 72, minHeight: 36, padding: '4px 8px' }} type="number" step="0.25" min={0} max={99} name={`per_${t.id}`} defaultValue={Number(s?.per_person ?? 1)} aria-label={`${t.name}: number per person`} />
                      <span style={{ color: 'var(--color-muted)' }}>each +</span>
                      <input className="fg-input" style={{ width: 64, minHeight: 36, padding: '4px 8px' }} type="number" min={0} max={500} name={`extra_${t.id}`} defaultValue={s?.extra ?? 0} aria-label={`${t.name}: extra`} />
                    </li>
                  )
                })}
              </ul>
            </fieldset>
          ) : (
            <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
              Add what you own under Gatherings → Tableware to pick plates and glasses here.
            </p>
          )}
          {data.recipes.length > 0 && (
            <fieldset>
              <legend className="fg-label">Recipes</legend>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
                {data.recipes.map((r) => (
                  <label key={r.id} className="flex items-center gap-2 text-sm" style={{ minHeight: 40 }}>
                    <input type="checkbox" name="recipe" value={r.id} defaultChecked={recipes.has(r.id)} style={{ width: 18, height: 18 }} />
                    {r.title}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </>
      ) : null}
    </FormDialog>
  )
}
