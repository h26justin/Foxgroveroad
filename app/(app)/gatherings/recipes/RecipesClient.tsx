'use client'

import { useState } from 'react'
import { ChefHat, Pencil, Plus } from 'lucide-react'
import { Button, EmptyState, Icon, PageHeader } from '@/components/ui'
import type { Recipe } from '@/lib/types/gatherings'
import { deleteRecipe, saveRecipe } from '../actions'
import { Field, FormDialog } from '../FormDialog'

const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean)
const lead = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}` : `${min}m`)

export function RecipeBody({ recipe: r }: { recipe: Recipe }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2 text-sm">
      <div>
        <h4 className="fg-section-label">Ingredients</h4>
        <ul style={{ listStyle: 'disc', paddingLeft: 18 }}>
          {lines(r.ingredients).map((l, i) => <li key={i}>{l}</li>)}
        </ul>
      </div>
      <div>
        <h4 className="fg-section-label">Method</h4>
        <ol style={{ listStyle: 'decimal', paddingLeft: 20 }}>
          {lines(r.method).map((l, i) => <li key={i} className="mb-1">{l}</li>)}
        </ol>
        {r.timeline.length > 0 && (
          <>
            <h4 className="fg-section-label" style={{ marginTop: 12 }}>Before serving</h4>
            <ul>
              {r.timeline.map((s, i) => <li key={i}><strong>{lead(s.before)}</strong> {s.text}</li>)}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}

export default function RecipesClient({ recipes, canEdit, loadError }: { recipes: Recipe[]; canEdit: boolean; loadError: string | null }) {
  const [editing, setEditing] = useState<Recipe | 'new' | null>(null)
  const [q, setQ] = useState('')
  const r = editing === 'new' ? null : editing
  const shown = recipes.filter((x) => `${x.title} ${x.category ?? ''} ${x.diet_notes ?? ''}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="max-w-3xl">
      <PageHeader
        back={{ href: '/gatherings', label: 'Gatherings' }}
        title="Recipes"
        description="Add these to a meal and their steps merge into one cooking timeline."
        actions={canEdit ? <Button variant="gold" icon={<Icon icon={Plus} size={16} />} onClick={() => setEditing('new')}>Add recipe</Button> : undefined}
      />
      {loadError && <div className="fg-msg-error mb-4">{loadError}</div>}
      {recipes.length === 0 && !loadError && <EmptyState icon={ChefHat} title="No recipes yet" body="Save the dishes you make for a crowd." />}
      {recipes.length > 5 && <input className="fg-input mb-4" type="search" placeholder="Search recipes" aria-label="Search recipes" value={q} onChange={(e) => setQ(e.target.value)} />}
      <ul className="space-y-2">
        {shown.map((x) => (
          <li key={x.id} className="fg-card p-4 flex items-start gap-2">
            <details className="flex-1 min-w-0">
              <summary style={{ cursor: 'pointer' }}>
                <span className="font-medium">{x.title}</span>{' '}
                <span className="text-sm" style={{ color: 'var(--color-muted)' }}>
                  {[x.category, x.serves && `serves ${x.serves}`, x.diet_notes].filter(Boolean).join(' · ')}
                </span>
              </summary>
              <RecipeBody recipe={x} />
            </details>
            {canEdit && (
              <Button variant="subtle" size="sm" iconOnly aria-label={`Edit ${x.title}`} onClick={() => setEditing(x)}>
                <Icon icon={Pencil} size={15} />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {editing && (
        <FormDialog
          size="lg"
          title={r ? `Edit ${r.title}` : 'Add recipe'}
          save={(fd) => saveRecipe(r?.id ?? null, fd)}
          remove={r ? { label: `Delete ${r.title}?`, body: 'It also comes off any meals that use it.', run: () => deleteRecipe(r.id) } : undefined}
          onClose={() => setEditing(null)}
        >
          <Field label="Title">{(p) => <input {...p} name="title" required maxLength={160} defaultValue={r?.title} />}</Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type">{(p) => <input {...p} name="category" maxLength={60} defaultValue={r?.category ?? ''} placeholder="Main, side, canapé" />}</Field>
            <Field label="Serves">{(p) => <input {...p} type="number" min={1} name="serves" defaultValue={r?.serves ?? ''} />}</Field>
          </div>
          <Field label="Diet notes">{(p) => <input {...p} name="diet_notes" maxLength={200} defaultValue={r?.diet_notes ?? ''} placeholder="Gluten free, contains nuts" />}</Field>
          <Field label="Ingredients" help="One per line">{(p) => <textarea {...p} name="ingredients" rows={6} defaultValue={r?.ingredients} />}</Field>
          <Field label="Method" help="One step per line">{(p) => <textarea {...p} name="method" rows={6} defaultValue={r?.method} />}</Field>
          <Field label="Timeline" help="Minutes before serving, then the step. One per line.">
            {(p) => <textarea {...p} name="timeline" rows={4} placeholder={'150 | Par-boil the potatoes\n60 | Potatoes in the oven at 200°C'} defaultValue={r?.timeline.map((s) => `${s.before} | ${s.text}`).join('\n')} />}
          </Field>
        </FormDialog>
      )}
    </div>
  )
}
