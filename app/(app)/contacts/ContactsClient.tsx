'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  BookUser,
  Hammer,
  House,
  KeyRound,
  Leaf,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  SprayCan,
  Star,
  Stethoscope,
  Trash2,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { Button, Dialog, EmptyState, Icon, PageHeader, useConfirm, useToast } from '@/components/ui'
import { createContact, updateContact, deleteContact } from './actions'

type Contact = {
  id: string
  name: string
  kind: string
  phone: string | null
  email: string | null
  notes: string | null
  is_pinned: boolean
}

const KIND_OPTIONS = [
  { value: 'plumber', label: 'Plumber' },
  { value: 'electrician', label: 'Electrician' },
  { value: 'locksmith', label: 'Locksmith' },
  { value: 'neighbour', label: 'Neighbour' },
  { value: 'gp', label: 'GP / Doctor' },
  { value: 'cleaner', label: 'Cleaner' },
  { value: 'gardener', label: 'Gardener' },
  { value: 'handyman', label: 'Handyman' },
  { value: 'other', label: 'Other' },
]

const KIND_ICON: Record<string, LucideIcon> = {
  plumber: Wrench,
  electrician: Zap,
  locksmith: KeyRound,
  neighbour: House,
  gp: Stethoscope,
  cleaner: SprayCan,
  gardener: Leaf,
  handyman: Hammer,
  other: BookUser,
}

export default function ContactsClient({
  contacts,
  isAdmin,
  kindLabels,
}: {
  contacts: Contact[]
  isAdmin: boolean
  kindLabels: Record<string, string>
}) {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const [, startTransition] = useTransition()
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Contact | null>(null)
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return contacts
    return contacts.filter((c) => {
      return (
        c.name.toLowerCase().includes(q) ||
        c.kind.toLowerCase().includes(q) ||
        (kindLabels[c.kind] ?? '').toLowerCase().includes(q) ||
        c.phone?.toLowerCase().includes(q) ||
        c.email?.toLowerCase().includes(q) ||
        c.notes?.toLowerCase().includes(q)
      )
    })
  }, [contacts, search, kindLabels])

  const formOpen = (adding || !!editing) && isAdmin
  const closeForm = () => {
    if (busy) return
    setAdding(false)
    setEditing(null)
    setError(null)
  }

  async function handleDelete(c: Contact) {
    const ok = await confirm({
      title: `Delete ${c.name}?`,
      body: 'This removes the contact for everyone.',
      confirmLabel: 'Delete',
      tone: 'danger',
    })
    if (!ok) return
    setBusy(true)
    startTransition(async () => {
      const r = await deleteContact(c.id)
      setBusy(false)
      if (r.error) {
        toast.error(r.error)
        return
      }
      toast.success('Contact deleted')
      router.refresh()
    })
  }

  return (
    <div>
      <PageHeader
        title="Contacts"
        description="Plumber, electrician, neighbour — the people you’ll want at 9pm when something breaks."
        actions={
          isAdmin && (
            <Button
              variant="gold"
              icon={<Icon icon={Plus} size={18} />}
              onClick={() => {
                setAdding(true)
                setEditing(null)
                setError(null)
              }}
            >
              New contact
            </Button>
          )
        }
      />

      <ContactForm
        open={formOpen}
        initial={editing}
        busy={busy}
        error={error}
        onCancel={closeForm}
        onSubmit={(fd, isUpdate) => {
          setBusy(true)
          setError(null)
          startTransition(async () => {
            const r = isUpdate ? await updateContact(fd) : await createContact(fd)
            setBusy(false)
            if (r.error) {
              setError(r.error)
              return
            }
            setAdding(false)
            setEditing(null)
            toast.success(isUpdate ? 'Contact saved' : 'Contact added')
            router.refresh()
          })
        }}
      />

      <div className="mb-4 relative" style={{ maxWidth: 360 }}>
        <label htmlFor="contacts-search" className="fg-sr-only">
          Search contacts
        </label>
        <Icon
          icon={Search}
          size={18}
          className="fg-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
        />
        <input
          id="contacts-search"
          type="search"
          placeholder="Search contacts…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="fg-input"
          style={{ paddingLeft: 40 }}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={contacts.length === 0 ? BookUser : Search}
          title={contacts.length === 0 ? 'No contacts yet' : 'No contacts match that search'}
          body={
            contacts.length === 0
              ? isAdmin
                ? 'Add the plumber, the electrician and a friendly neighbour.'
                : 'Ask the admin to add some.'
              : undefined
          }
        />
      ) : (
        <ul className="space-y-2">
          {filtered.map((c) => (
            <li key={c.id}>
              <ContactCard
                contact={c}
                kindLabel={kindLabels[c.kind] ?? c.kind}
                isAdmin={isAdmin}
                busy={busy}
                onEdit={() => {
                  setEditing(c)
                  setAdding(false)
                  setError(null)
                }}
                onDelete={() => handleDelete(c)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ContactCard({
  contact,
  kindLabel,
  isAdmin,
  busy,
  onEdit,
  onDelete,
}: {
  contact: Contact
  kindLabel: string
  isAdmin: boolean
  busy: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <div className={`fg-card p-4${contact.is_pinned ? ' fg-card-accent-gold' : ''}`}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-start gap-3 min-w-0">
          <span className="fg-icon-chip">
            <Icon icon={KIND_ICON[contact.kind] ?? BookUser} size={20} />
          </span>
          <div className="min-w-0">
            <h2 className="text-lead fg-ink inline-flex items-center gap-1.5">
              {contact.name}
              {contact.is_pinned && (
                <Icon icon={Star} size={14} label="Pinned" className="fg-tone-gold" fill="currentColor" />
              )}
            </h2>
            <div className="text-meta fg-muted">{kindLabel}</div>
            <div className="mt-2 flex flex-col gap-1 text-small fg-ink">
              {contact.phone && (
                <a href={`tel:${contact.phone}`} className="fg-link inline-flex items-center gap-1.5 min-h-[32px]">
                  <Icon icon={Phone} size={16} />
                  {contact.phone}
                </a>
              )}
              {contact.email && (
                <a
                  href={`mailto:${contact.email}`}
                  className="fg-link inline-flex items-center gap-1.5 min-h-[32px] break-all"
                >
                  <Icon icon={Mail} size={16} />
                  {contact.email}
                </a>
              )}
              {contact.notes && <div className="text-small mt-1 italic fg-muted">{contact.notes}</div>}
            </div>
          </div>
        </div>

        {isAdmin && (
          <div className="flex gap-2 shrink-0">
            <Button variant="ghost" size="sm" onClick={onEdit} icon={<Icon icon={Pencil} size={16} />}>
              Edit
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={onDelete}
              disabled={busy}
              icon={<Icon icon={Trash2} size={16} />}
            >
              Delete
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

function ContactForm({
  open,
  initial,
  busy,
  error,
  onSubmit,
  onCancel,
}: {
  open: boolean
  initial: Contact | null
  busy: boolean
  error: string | null
  onSubmit: (fd: FormData, isUpdate: boolean) => void
  onCancel: () => void
}) {
  const isUpdate = !!initial

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      dismissible={!busy}
      title={isUpdate ? 'Edit contact' : 'New contact'}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="contact-form" loading={busy}>
            {isUpdate ? 'Save changes' : 'Add contact'}
          </Button>
        </>
      }
    >
      <form
        key={initial?.id ?? 'new'}
        id="contact-form"
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          if (initial) fd.set('id', initial.id)
          onSubmit(fd, isUpdate)
        }}
      >
        {error && (
          <div className="fg-msg-error" role="alert">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="fg-label" htmlFor="contact-name">
              Name
            </label>
            <input
              id="contact-name"
              name="name"
              type="text"
              required
              maxLength={200}
              defaultValue={initial?.name ?? ''}
              className="fg-input"
            />
          </div>
          <div>
            <label className="fg-label" htmlFor="contact-kind">
              Type
            </label>
            <select id="contact-kind" name="kind" defaultValue={initial?.kind ?? 'plumber'} className="fg-input">
              {KIND_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="fg-label" htmlFor="contact-phone">
              Phone
            </label>
            <input
              id="contact-phone"
              name="phone"
              type="tel"
              defaultValue={initial?.phone ?? ''}
              className="fg-input"
              placeholder="+44 ..."
            />
          </div>
          <div>
            <label className="fg-label" htmlFor="contact-email">
              Email
            </label>
            <input
              id="contact-email"
              name="email"
              type="email"
              defaultValue={initial?.email ?? ''}
              className="fg-input"
            />
          </div>
        </div>

        <div>
          <label className="fg-label" htmlFor="contact-notes">
            Notes (optional)
          </label>
          <textarea
            id="contact-notes"
            name="notes"
            rows={2}
            defaultValue={initial?.notes ?? ''}
            className="fg-input"
            placeholder="When to call, what they're good at, etc."
            maxLength={1000}
          />
        </div>

        <label className="flex items-center gap-2 min-h-[44px]">
          <input type="checkbox" name="is_pinned" value="1" defaultChecked={initial?.is_pinned ?? false} />
          <span className="text-small">Pin to top (frequently used)</span>
        </label>
      </form>
    </Dialog>
  )
}
