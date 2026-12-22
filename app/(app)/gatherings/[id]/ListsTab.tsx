'use client'

import { useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { Button, Icon } from '@/components/ui'
import { formatDateShort } from '@/lib/dates'
import type { GatheringTask, TaskList } from '@/lib/types/gatherings'
import { deleteTask, saveTask } from '../actions'
import { Field, FormDialog } from '../FormDialog'
import { TaskTick } from '../TaskTick'
import type { TabProps } from './GatheringClient'

const LISTS: { key: TaskList; label: string; help: string }[] = [
  { key: 'todo', label: 'To do', help: 'Things for the hosts' },
  { key: 'shopping', label: 'Shopping', help: 'What to buy' },
  { key: 'order', label: 'Orders and deliveries', help: 'What’s been ordered and when it lands' },
  { key: 'staff', label: 'Housekeeping', help: 'Shows on the housekeeping page the day before and on the day' },
]

export default function ListsTab({ data, people, canEdit, today }: TabProps) {
  const [dialog, setDialog] = useState<{ task: GatheringTask | null; list: TaskList } | null>(null)
  const nameOf = new Map(people.map((p) => [p.id, p.full_name]))
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
      {LISTS.filter((l) => canEdit || l.key === 'staff').map((l) => {
        const rows = data.tasks.filter((t) => t.list === l.key).sort((a, b) => Number(!!a.done_at) - Number(!!b.done_at))
        const open = rows.filter((t) => !t.done_at).length
        return (
          <section key={l.key} className="fg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg">
                {l.label} <span className="text-sm" style={{ fontFamily: 'var(--font-sans)', fontWeight: 400, color: 'var(--color-muted)' }}>{open} left</span>
              </h2>
              {canEdit && (
                <Button variant="subtle" size="sm" iconOnly aria-label={`Add to ${l.label}`} onClick={() => setDialog({ task: null, list: l.key })}>
                  <Icon icon={Plus} size={16} />
                </Button>
              )}
            </div>
            <p className="text-xs mb-1" style={{ color: 'var(--color-muted)' }}>{l.help}</p>
            <ul>
              {rows.map((t) => {
                const late = !t.done_at && t.due_on && t.due_on < today
                const meta = [t.due_on && `${late ? 'Was due' : 'Due'} ${formatDateShort(t.due_on)}`, t.assigned_to && nameOf.get(t.assigned_to), t.notes].filter(Boolean).join(' · ')
                return (
                  <li key={t.id} style={{ borderTop: '1px solid var(--color-border)' }}>
                    <div className="flex items-start gap-2">
                      <TaskTick id={t.id} title={t.title} done={!!t.done_at} />
                      {canEdit && (
                        <Button variant="subtle" size="sm" iconOnly aria-label={`Edit ${t.title}`} onClick={() => setDialog({ task: t, list: t.list })}>
                          <Icon icon={Pencil} size={14} />
                        </Button>
                      )}
                    </div>
                    {meta && <div className="text-xs pb-2" style={{ paddingLeft: 32, color: late ? 'var(--color-red)' : 'var(--color-muted)' }}>{meta}</div>}
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      {dialog && (
        <FormDialog
          title={dialog.task ? 'Edit item' : 'Add item'}
          save={(fd) => saveTask(data.gathering.id, dialog.task?.id ?? null, fd)}
          remove={dialog.task ? { label: 'Delete this item?', body: dialog.task.title, run: () => deleteTask(dialog.task!.id) } : undefined}
          onClose={() => setDialog(null)}
        >
          <Field label="What">{(p) => <input {...p} name="title" required maxLength={300} defaultValue={dialog.task?.title} />}</Field>
          <Field label="List">
            {(p) => (
              <select {...p} name="list" defaultValue={dialog.list}>
                {LISTS.map((l) => (
                  <option key={l.key} value={l.key}>{l.label}</option>
                ))}
              </select>
            )}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Due">{(p) => <input {...p} type="date" name="due_on" defaultValue={dialog.task?.due_on ?? ''} />}</Field>
            <Field label="Who">
              {(p) => (
                <select {...p} name="assigned_to" defaultValue={dialog.task?.assigned_to ?? ''}>
                  <option value="">Anyone</option>
                  {people.map((x) => (
                    <option key={x.id} value={x.id}>{x.full_name}</option>
                  ))}
                </select>
              )}
            </Field>
          </div>
          <Field label="Notes">{(p) => <textarea {...p} name="notes" rows={2} maxLength={1000} defaultValue={dialog.task?.notes ?? ''} />}</Field>
        </FormDialog>
      )}
    </div>
  )
}
