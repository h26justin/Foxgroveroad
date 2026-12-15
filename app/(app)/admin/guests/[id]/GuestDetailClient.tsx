'use client'

import { useId, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  updateGuest,
  linkGuestToProfile,
  unlinkGuestFromProfile,
  deleteGuest,
} from '../actions'
import { CalendarDays, Link2, Phone, Trash2, Unlink } from 'lucide-react'
import {
  Button,
  EmptyState,
  Icon,
  PageHeader,
  useConfirm,
  useToast,
} from '@/components/ui'

type LinkedProfile = {
  id: string
  full_name: string
  role: string
  phone: string | null
}

type Guest = {
  id: string
  full_name: string
  linked_profile_id: string | null
  dietary_notes: string
  allergies: string
  room_preference: string
  things_they_bring: string
  general_notes: string
  linked_profile: LinkedProfile | null
}

type LinkableProfile = { id: string; full_name: string; role: string }

type Stay = {
  key: string
  check_in: string
  check_out: string
  status: string
  notes: string | null
  source: 'as_guest' | 'as_requester'
  request_id: string | null
}

export default function GuestDetailClient({
  guest,
  linkableProfiles,
  stays,
}: {
  guest: Guest
  linkableProfiles: LinkableProfile[]
  stays: Stay[]
}) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const confirm = useConfirm()
  const toast = useToast()

  const [fullName, setFullName] = useState(guest.full_name)
  const [dietary, setDietary] = useState(guest.dietary_notes)
  const [allergies, setAllergies] = useState(guest.allergies)
  const [roomPref, setRoomPref] = useState(guest.room_preference)
  const [thingsBring, setThingsBring] = useState(guest.things_they_bring)
  const [general, setGeneral] = useState(guest.general_notes)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [linkingMode, setLinkingMode] = useState(false)
  const [linkProfileId, setLinkProfileId] = useState('')

  const isDirty =
    fullName !== guest.full_name ||
    dietary !== guest.dietary_notes ||
    allergies !== guest.allergies ||
    roomPref !== guest.room_preference ||
    thingsBring !== guest.things_they_bring ||
    general !== guest.general_notes

  async function handleSave() {
    setError(null)
    if (!fullName.trim()) {
      setError('Name is required')
      return
    }
    setBusy(true)
    const fd = new FormData()
    fd.append('guest_id', guest.id)
    fd.append('full_name', fullName.trim())
    fd.append('dietary_notes', dietary)
    fd.append('allergies', allergies)
    fd.append('room_preference', roomPref)
    fd.append('things_they_bring', thingsBring)
    fd.append('general_notes', general)
    const r = await updateGuest(fd)
    setBusy(false)
    if (r.error) {
      setError(r.error)
      return
    }
    toast.success('Guest notes saved.')
    startTransition(() => router.refresh())
  }

  async function handleLink() {
    if (!linkProfileId) return
    setBusy(true)
    setError(null)
    const r = await linkGuestToProfile(guest.id, linkProfileId)
    setBusy(false)
    if (r.error) {
      setError(r.error)
      return
    }
    setLinkingMode(false)
    setLinkProfileId('')
    toast.success('Linked to account.')
    startTransition(() => router.refresh())
  }

  async function handleUnlink() {
    const ok = await confirm({
      title: 'Unlink this guest from the account?',
      body: 'Notes stay attached to the guest.',
      confirmLabel: 'Unlink',
    })
    if (!ok) return
    setBusy(true)
    setError(null)
    const r = await unlinkGuestFromProfile(guest.id)
    setBusy(false)
    if (r.error) {
      setError(r.error)
      return
    }
    toast.success('Unlinked.')
    startTransition(() => router.refresh())
  }

  async function handleDelete() {
    const ok = await confirm({
      title: `Delete the guest record for “${guest.full_name}”?`,
      body: 'Notes will be lost. Bed bookings that had this guest assigned will keep their text labels but won’t link back.',
      confirmLabel: 'Delete guest',
      tone: 'danger',
    })
    if (!ok) return
    setBusy(true)
    setError(null)
    const r = await deleteGuest(guest.id)
    if (r?.error) {
      setBusy(false)
      setError(r.error)
    }
    // On success, deleteGuest redirects server-side
  }

  return (
    <div>
      <PageHeader
        back={{ href: '/admin/guests', label: 'All guests' }}
        eyebrow="Guest"
        title={guest.full_name}
        description={
          guest.linked_profile ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              <span className="fg-pill fg-pill-muted fg-pill-icon">
                <Icon icon={Link2} size={12} />
                {guest.linked_profile.role}
              </span>
              {guest.linked_profile.phone && (
                <a
                  href={`tel:${guest.linked_profile.phone}`}
                  className="fg-link inline-flex items-center gap-1"
                >
                  <Icon icon={Phone} size={14} />
                  {guest.linked_profile.phone}
                </a>
              )}
            </span>
          ) : undefined
        }
      />

      {error && <div className="fg-msg-error mb-4">{error}</div>}

      {/* Account link card */}
      <section className="fg-card p-4 mb-6">
        <h2 className="fg-section-title">Account link</h2>
        {guest.linked_profile ? (
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <div
                className="text-sm fg-ink"
              >
                Linked to{' '}
                <strong>{guest.linked_profile.full_name}</strong>
              </div>
              <div
                className="text-meta mt-1 fg-muted"
              >
                Notes here apply when this person logs in to make
                bookings, and stay history merges across both sources.
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              icon={<Icon icon={Unlink} size={16} />}
              onClick={handleUnlink}
              disabled={busy}
            >
              Unlink
            </Button>
          </div>
        ) : linkingMode ? (
          <div className="space-y-3">
            <p
              className="text-meta fg-muted"
            >
              Link this guest to an account holder. Their stay history
              will merge.
            </p>
            <label className="fg-sr-only" htmlFor="guest-link-profile">
              Account to link
            </label>
            <select
              id="guest-link-profile"
              value={linkProfileId}
              onChange={(e) => setLinkProfileId(e.target.value)}
              className="fg-input"
            >
              <option value="">— pick an account —</option>
              {linkableProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} ({p.role})
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <Button
                variant="gold"
                onClick={handleLink}
                loading={busy}
                disabled={busy || !linkProfileId}
              >
                Link
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setLinkingMode(false)
                  setLinkProfileId('')
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p
              className="text-meta fg-muted"
            >
              Not linked. They&apos;re a guest, not an account holder.
              Link them if they sign up later.
            </p>
            {linkableProfiles.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                icon={<Icon icon={Link2} size={16} />}
                onClick={() => setLinkingMode(true)}
              >
                Link to account
              </Button>
            )}
          </div>
        )}
      </section>

      {/* Edit form */}
      <section className="mb-8">
        <h2 className="fg-section-title">Notes</h2>
        <div className="fg-card p-5 space-y-4">
          <div>
            <label className="fg-label" htmlFor="guest-full-name">
              Name
            </label>
            <input
              id="guest-full-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              maxLength={200}
              className="fg-input"
            />
          </div>

          <NoteField
            label="Allergies / medical"
            hint="Important — flagged separately so it doesn’t get lost."
            value={allergies}
            onChange={setAllergies}
            rows={2}
            max={500}
            emphasis
          />
          <NoteField
            label="Dietary notes"
            hint="What they don’t eat, what they prefer."
            value={dietary}
            onChange={setDietary}
            rows={2}
            max={500}
          />
          <NoteField
            label="Room preference"
            hint="Which room they like best, which to avoid."
            value={roomPref}
            onChange={setRoomPref}
            rows={2}
            max={500}
          />
          <NoteField
            label="Things they bring"
            hint="Pets, gear, special items — affects what to prep."
            value={thingsBring}
            onChange={setThingsBring}
            rows={2}
            max={500}
          />
          <NoteField
            label="General notes / quirks"
            hint="Anything else worth remembering."
            value={general}
            onChange={setGeneral}
            rows={4}
            max={1000}
          />

          <div className="flex items-center gap-3 pt-2">
            <Button
              variant="gold"
              onClick={handleSave}
              loading={busy}
              disabled={busy || !isDirty}
            >
              Save
            </Button>
            {isDirty && !busy && (
              <span
                className="text-meta fg-muted"
              >
                Unsaved changes
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Stay history */}
      <section className="mb-8">
        <h2 className="fg-section-title">Stay history</h2>

        {stays.length === 0 ? (
          <EmptyState icon={CalendarDays} title="No stays recorded yet" compact />
        ) : (
          <div className="space-y-2">
            {stays.map((s) => (
              <StayRow key={s.key} stay={s} />
            ))}
          </div>
        )}
      </section>

      {/* Danger zone */}
      <section>
        <Button
          variant="danger"
          size="sm"
          icon={<Icon icon={Trash2} size={16} />}
          onClick={handleDelete}
          disabled={busy}
        >
          Delete guest record
        </Button>
      </section>
    </div>
  )
}

function StayRow({ stay }: { stay: Stay }) {
  const ci = new Date(stay.check_in + 'T00:00:00')
  const co = new Date(stay.check_out + 'T00:00:00')
  const nights = Math.round((co.getTime() - ci.getTime()) / 86400000)

  const statusMeta: Record<string, { label: string; cls: string }> = {
    approved: { label: 'Approved', cls: 'fg-pill-green' },
    pending: { label: 'Pending', cls: 'fg-pill-amber' },
    cancelled: { label: 'Cancelled', cls: 'fg-pill-muted' },
    declined: { label: 'Declined', cls: 'fg-pill-muted' },
  }
  const m = statusMeta[stay.status] ?? {
    label: stay.status,
    cls: 'fg-pill-muted',
  }

  return (
    <div className="fg-card p-3">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div
            className="text-sm fg-ink"
          >
            {ci.toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}{' '}
            →{' '}
            {co.toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </div>
          <div
            className="text-meta mt-1 fg-muted"
          >
            {nights} night{nights === 1 ? '' : 's'} ·{' '}
            {stay.source === 'as_requester'
              ? 'requested the booking'
              : 'assigned to a bed'}
          </div>
          {stay.notes && (
            <div
              className="text-meta mt-2 italic fg-ink"
            >
              &ldquo;{stay.notes}&rdquo;
            </div>
          )}
        </div>
        <span className={`fg-pill ${m.cls}`}>{m.label}</span>
      </div>
    </div>
  )
}

function NoteField({
  label,
  hint,
  value,
  onChange,
  rows,
  max,
  emphasis,
}: {
  label: string
  hint: string
  value: string
  onChange: (v: string) => void
  rows: number
  max: number
  emphasis?: boolean
}) {
  const id = useId()
  return (
    <div>
      <label
        htmlFor={id}
        className={`fg-label${emphasis ? ' fg-tone-amber' : ''}`}
      >
        {label}
      </label>
      <textarea
        id={id}
        aria-describedby={`${id}-hint`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        maxLength={max}
        className="fg-input"
        placeholder={hint}
      />
      <div
        className="text-meta mt-1 flex justify-between fg-muted"
      >
        <span id={`${id}-hint`}>{hint}</span>
        <span>
          {value.length}/{max}
        </span>
      </div>
    </div>
  )
}
