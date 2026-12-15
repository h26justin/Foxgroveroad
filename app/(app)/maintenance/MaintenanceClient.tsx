'use client'

import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarCheck, Check, Pencil, Phone, Plus, Trash2, Wrench } from 'lucide-react'
import { addSuggestedItem, deleteMaintenanceItem, markMaintenanceDone, saveMaintenanceItem } from './actions'
import { daysBetween, frequencyLabel, MAINTENANCE_SUGGESTIONS } from './schedule'
import type { MaintenanceItemRow } from '@/lib/types/new-tables'
import { Button, Dialog, EmptyState, Icon, PageHeader, useConfirm, useToast } from '@/components/ui'

type Contact = { id: string; name: string; phone: string | null; kind: string }

const SOON_DAYS = 30

function fmtDate(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function dueText(next: string | null, today: string) {
  if (!next) return 'Not scheduled'
  const d = daysBetween(today, next)
  if (d < 0) return `Overdue by ${-d} day${d === -1 ? '' : 's'}`
  if (d === 0) return 'Due today'
  if (d === 1) return 'Due tomorrow'
  if (d <= 60) return `Due in ${d} days`
  return `Due ${fmtDate(next)}`
}

export default function MaintenanceClient({
  items,
  contacts,
  isAdmin,
  today,
  loadError,
}: {
  items: MaintenanceItemRow[]
  contacts: Contact[]
  isAdmin: boolean
  today: string
  loadError: string | null
}) {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const [editing, setEditing] = useState<MaintenanceItemRow | 'new' | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const contactById = useMemo(() => new Map(contacts.map((c) => [c.id, c])), [contacts])

  const sections = useMemo(() => {
    const overdue: MaintenanceItemRow[] = []
    const soon: MaintenanceItemRow[] = []
    const later: MaintenanceItemRow[] = []
    const unscheduled: MaintenanceItemRow[] = []
    for (const it of items) {
      if (!it.next_due_on) unscheduled.push(it)
      else {
        const d = daysBetween(today, it.next_due_on)
        if (d < 0) overdue.push(it)
        else if (d <= SOON_DAYS) soon.push(it)
        else later.push(it)
      }
    }
    return [
      { key: 'overdue', title: 'Overdue', items: overdue, tone: 'var(--color-red)' },
      { key: 'soon', title: `Due in the next ${SOON_DAYS} days`, items: soon, tone: 'var(--color-amber)' },
      { key: 'later', title: 'Later', items: later, tone: 'var(--color-muted)' },
      { key: 'unscheduled', title: 'Not scheduled', items: unscheduled, tone: 'var(--color-muted)' },
    ].filter((s) => s.items.length > 0)
  }, [items, today])

  const missingSuggestions = MAINTENANCE_SUGGESTIONS.filter(
    (s) => !items.some((it) => it.name.toLowerCase() === s.name.toLowerCase()),
  )

  async function done(it: MaintenanceItemRow) {
    setBusy(it.id)
    const r = await markMaintenanceDone(it.id)
    setBusy(null)
    if (r.error) return toast.error(r.error)
    toast.success(r.nextDue ? `${it.name} done — next due ${fmtDate(r.nextDue)}` : `${it.name} marked done`)
    router.refresh()
  }

  async function addSuggestion(name: string) {
    setBusy(name)
    const r = await addSuggestedItem(name)
    setBusy(null)
    if (r.error) return toast.error(r.error)
    toast.success(`Added ${name}`)
    router.refresh()
  }

  async function remove(it: MaintenanceItemRow) {
    const ok = await confirm({ title: `Delete ${it.name}?`, body: 'Its history will be lost.', confirmLabel: 'Delete', tone: 'danger' })
    if (!ok) return
    const r = await deleteMaintenanceItem(it.id)
    if (r.error) return toast.error(r.error)
    toast.success(`${it.name} deleted`)
    router.refresh()
  }

  const suggestionButtons = (variant: 'gold' | 'ghost') => (
    <div className="flex flex-wrap gap-2 justify-center">
      {missingSuggestions.map((s) => (
        <Button
          key={s.name}
          variant={variant}
          size="sm"
          icon={<Icon icon={Plus} size={14} />}
          loading={busy === s.name}
          onClick={() => addSuggestion(s.name)}
        >
          {s.name} ({frequencyLabel(s.frequency_months).toLowerCase()})
        </Button>
      ))}
    </div>
  )

  return (
    <div>
      <PageHeader
        title="Maintenance"
        description="Planned checks and services for the house."
        actions={
          isAdmin ? (
            <Button variant="gold" icon={<Icon icon={Plus} size={16} />} onClick={() => setEditing('new')}>
              Add item
            </Button>
          ) : undefined
        }
      />

      {loadError && <div className="fg-msg-error mb-4">{loadError}</div>}

      {items.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="Nothing scheduled yet"
          body={isAdmin ? 'Start with the usual UK checks — each is added as due today so you can set when it was last done.' : 'An admin can add planned maintenance here.'}
          action={isAdmin ? suggestionButtons('gold') : undefined}
        />
      ) : (
        <div className="space-y-6">
          {sections.map((sec) => (
            <section key={sec.key} aria-labelledby={`mnt-${sec.key}`}>
              <h2 id={`mnt-${sec.key}`} className="fg-section-label" style={{ color: sec.tone }}>
                {sec.title} ({sec.items.length})
              </h2>
              <ul className="space-y-2">
                {sec.items.map((it) => {
                  const contact = it.contact_id ? contactById.get(it.contact_id) : undefined
                  return (
                    <li
                      key={it.id}
                      className="fg-card p-3 flex items-start gap-3 flex-wrap"
                      style={sec.key === 'overdue' ? { borderLeft: '4px solid var(--color-red)' } : undefined}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium flex items-center gap-2 flex-wrap" style={{ color: 'var(--color-ink)' }}>
                          {it.name}
                          {it.category && <span className="fg-pill fg-pill-muted text-xs">{it.category}</span>}
                        </div>
                        <div className="text-xs fg-mono mt-1 flex flex-wrap gap-x-3 gap-y-1" style={{ color: 'var(--color-muted)' }}>
                          <span style={{ color: sec.key === 'overdue' ? 'var(--color-red)' : undefined }}>{dueText(it.next_due_on, today)}</span>
                          <span>{frequencyLabel(it.frequency_months)}</span>
                          <span>{it.last_done_on ? `Last done ${fmtDate(it.last_done_on)}` : 'Never recorded'}</span>
                          {contact && (
                            <span className="inline-flex items-center gap-1">
                              <Icon icon={Phone} size={12} />
                              {contact.phone ? (
                                <a href={`tel:${contact.phone.replace(/\s+/g, '')}`} style={{ color: 'var(--color-gold-text)' }}>
                                  {contact.name}
                                </a>
                              ) : (
                                <Link href="/contacts" style={{ color: 'var(--color-gold-text)' }}>
                                  {contact.name}
                                </Link>
                              )}
                            </span>
                          )}
                        </div>
                        {it.notes && (
                          <p className="text-xs mt-1" style={{ color: 'var(--color-ink)' }}>
                            {it.notes}
                          </p>
                        )}
                      </div>
                      {isAdmin && (
                        <div className="flex gap-1 items-center">
                          <Button variant={sec.key === 'overdue' || sec.key === 'soon' ? 'gold' : 'ghost'} size="sm" icon={<Icon icon={Check} size={14} />} loading={busy === it.id} onClick={() => done(it)}>
                            Mark done
                          </Button>
                          <Button variant="subtle" size="sm" iconOnly aria-label={`Edit ${it.name}`} onClick={() => setEditing(it)}>
                            <Icon icon={Pencil} size={15} />
                          </Button>
                          <Button variant="subtle" size="sm" iconOnly aria-label={`Delete ${it.name}`} onClick={() => remove(it)}>
                            <Icon icon={Trash2} size={15} />
                          </Button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}

          {isAdmin && missingSuggestions.length > 0 && (
            <details className="fg-card p-4">
              <summary className="text-sm" style={{ cursor: 'pointer', color: 'var(--color-muted)' }}>
                <Icon icon={CalendarCheck} size={14} /> Add a common check
              </summary>
              <div className="mt-3">{suggestionButtons('ghost')}</div>
            </details>
          )}
        </div>
      )}

      {editing && (
        <ItemDialog
          item={editing === 'new' ? null : editing}
          contacts={contacts}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null)
            toast.success(msg)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}

function ItemDialog({
  item,
  contacts,
  onClose,
  onSaved,
}: {
  item: MaintenanceItemRow | null
  contacts: Contact[]
  onClose: () => void
  onSaved: (msg: string) => void
}) {
  const formRef = useRef<HTMLFormElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const r = await saveMaintenanceItem(item?.id ?? null, new FormData(e.currentTarget))
    setBusy(false)
    if (r.error) setError(r.error)
    else onSaved(item ? 'Item updated' : 'Item added')
  }

  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!busy}
      title={item ? `Edit ${item.name}` : 'Add maintenance item'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => formRef.current?.requestSubmit()} loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form ref={formRef} onSubmit={submit} className="space-y-3">
        {error && (
          <div className="fg-msg-error" role="alert">
            {error}
          </div>
        )}
        <div>
          <label className="fg-label" htmlFor="m-name">
            Name
          </label>
          <input id="m-name" name="name" required maxLength={120} defaultValue={item?.name ?? ''} className="fg-input" placeholder="Boiler service" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="fg-label" htmlFor="m-category">
              Category
            </label>
            <input id="m-category" name="category" maxLength={60} defaultValue={item?.category ?? ''} className="fg-input" placeholder="Heating" />
          </div>
          <div>
            <label className="fg-label" htmlFor="m-freq">
              Every (months)
            </label>
            <input
              id="m-freq"
              name="frequency_months"
              type="number"
              min={1}
              max={240}
              step={1}
              defaultValue={item?.frequency_months ?? ''}
              className="fg-input"
              placeholder="12"
            />
          </div>
          <div>
            <label className="fg-label" htmlFor="m-last">
              Last done
            </label>
            <input id="m-last" name="last_done_on" type="date" defaultValue={item?.last_done_on ?? ''} className="fg-input" />
          </div>
          <div>
            <label className="fg-label" htmlFor="m-next">
              Next due
            </label>
            <input id="m-next" name="next_due_on" type="date" defaultValue={item?.next_due_on ?? ''} className="fg-input" aria-describedby="m-next-help" />
          </div>
        </div>
        <p id="m-next-help" className="fg-helptext text-xs" style={{ color: 'var(--color-muted)' }}>
          With a last-done date and a frequency, the next due date is worked out for you.
        </p>
        <div>
          <label className="fg-label" htmlFor="m-contact">
            Contact
          </label>
          <select id="m-contact" name="contact_id" defaultValue={item?.contact_id ?? ''} className="fg-input">
            <option value="">None</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.kind ? ` (${c.kind})` : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="fg-label" htmlFor="m-notes">
            Notes
          </label>
          <textarea id="m-notes" name="notes" rows={2} maxLength={1000} defaultValue={item?.notes ?? ''} className="fg-input" />
        </div>
      </form>
    </Dialog>
  )
}
