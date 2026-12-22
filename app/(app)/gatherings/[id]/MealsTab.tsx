'use client'

import { useState } from 'react'
import { Pencil, Plus, Utensils } from 'lucide-react'
import { Button, EmptyState, Icon } from '@/components/ui'
import { cookingTimeline, fmtTime, mealCount, tableSetting } from '@/lib/gatherings/logic'
import type { GatheringItem } from '@/lib/types/gatherings'
import { RecipeBody } from '../recipes/RecipesClient'
import type { TabProps } from './GatheringClient'
import ItemDialog from './ItemDialog'
import { SettingList } from '../SettingList'

export default function MealsTab({ data, canEdit, today }: TabProps) {
  const meals = data.items.filter((i) => i.kind === 'meal')
  const [dialog, setDialog] = useState<GatheringItem | 'new' | null>(null)

  return (
    <div>
      {canEdit && (
        <div className="flex justify-end mb-4">
          <Button variant="gold" size="sm" icon={<Icon icon={Plus} size={15} />} onClick={() => setDialog('new')}>
            Add meal
          </Button>
        </div>
      )}
      {meals.length === 0 && <EmptyState icon={Utensils} title="No meals planned yet" body={canEdit ? 'Each meal works out how many you’re cooking for, who can’t eat what, and what to lay.' : undefined} />}
      <div className="space-y-3">
        {meals.map((m) => {
          const c = mealCount(m, data.guests)
          const setting = tableSetting(c.covers, data.settings.filter((s) => s.item_id === m.id), data.tableware)
          const ids = new Set(data.itemRecipes.filter((r) => r.item_id === m.id).map((r) => r.recipe_id))
          const recipes = data.recipes.filter((r) => ids.has(r.id))
          const steps = m.at_time ? cookingTimeline(m.day, m.at_time, recipes) : []
          return (
            <article key={m.id} className="fg-card p-4" style={m.day < today ? { opacity: 0.7 } : undefined}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm" style={{ color: 'var(--color-muted)' }}>
                    {new Date(m.day + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                    {m.at_time && `, ${fmtTime(m.at_time)}`}
                  </div>
                  <h2 className="text-xl">{m.title}</h2>
                </div>
                {canEdit && (
                  <Button variant="subtle" size="sm" iconOnly aria-label={`Edit ${m.title}`} onClick={() => setDialog(m)}>
                    <Icon icon={Pencil} size={15} />
                  </Button>
                )}
              </div>
              {m.details && <p className="text-sm mt-1" style={{ whiteSpace: 'pre-line' }}>{m.details}</p>}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
                <div>
                  <h3 className="fg-section-label">Cooking for {c.covers}</h3>
                  {c.unconfirmed > 0 && <p className="text-sm">{c.unconfirmed} not confirmed yet</p>}
                  {c.diets.length > 0 ? (
                    <ul className="text-sm">
                      {c.diets.map((d, i) => (
                        <li key={i}>
                          <strong>{d.name}:</strong> {d.diet}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm" style={{ color: 'var(--color-muted)' }}>No diets noted</p>
                  )}
                </div>
                <div>
                  <h3 className="fg-section-label">
                    Lay for {c.covers}
                    {m.lay_by && ` by ${fmtTime(m.lay_by)}`}
                  </h3>
                  {m.table_notes && <p className="text-sm mb-1" style={{ whiteSpace: 'pre-line' }}>{m.table_notes}</p>}
                  <SettingList lines={setting} />
                  {!m.table_notes && setting.length === 0 && <p className="text-sm" style={{ color: 'var(--color-muted)' }}>No table plan</p>}
                </div>
              </div>
              {steps.length > 0 && (
                <details className="mt-3">
                  <summary className="text-sm font-medium" style={{ cursor: 'pointer', minHeight: 32 }}>Cooking timeline ({steps.length} steps)</summary>
                  <ol>
                    {steps.map((s, i) => (
                      <li key={i} className="flex gap-3 text-sm py-2" style={{ borderTop: '1px solid var(--color-border)' }}>
                        <strong style={{ width: 96, flex: 'none' }}>
                          {s.day !== m.day && `${new Date(s.day + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short' })} `}
                          {fmtTime(s.time)}
                        </strong>
                        <span>
                          {s.text} <span style={{ color: 'var(--color-muted)' }}>({s.recipe})</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </details>
              )}
              {recipes.map((r) => (
                <details key={r.id} className="mt-2">
                  <summary className="text-sm font-medium" style={{ cursor: 'pointer', minHeight: 32 }}>
                    {r.title}
                    {r.serves && r.serves !== c.covers && <span style={{ color: 'var(--color-muted)' }}> (recipe serves {r.serves}, you have {c.covers})</span>}
                  </summary>
                  <RecipeBody recipe={r} />
                </details>
              ))}
              {recipes.some((r) => r.timeline.length) && !m.at_time && <p className="text-sm mt-2" style={{ color: 'var(--color-muted)' }}>Add a serving time to see the cooking timeline.</p>}
            </article>
          )
        })}
      </div>
      {dialog && <ItemDialog data={data} item={dialog === 'new' ? null : dialog} onClose={() => setDialog(null)} />}
    </div>
  )
}
