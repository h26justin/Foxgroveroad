'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createGuest } from './actions'
import { Plus } from 'lucide-react'
import { Button, Dialog, Icon } from '@/components/ui'

type LinkableProfile = { id: string; full_name: string; role: string }

export default function AddGuestButton({
  linkableProfiles,
}: {
  linkableProfiles: LinkableProfile[]
}) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [open, setOpen] = useState(false)
  const [fullName, setFullName] = useState('')
  const [linkedProfileId, setLinkedProfileId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function close() {
    if (busy) return
    setOpen(false)
    setFullName('')
    setLinkedProfileId('')
    setError(null)
  }

  async function handleSubmit() {
    setError(null)
    if (!fullName.trim()) {
      setError('Name is required')
      return
    }
    setBusy(true)
    const fd = new FormData()
    fd.append('full_name', fullName.trim())
    if (linkedProfileId) fd.append('linked_profile_id', linkedProfileId)
    const r = await createGuest(fd)
    setBusy(false)
    if (r.error) {
      setError(r.error)
      return
    }
    setOpen(false)
    setFullName('')
    setLinkedProfileId('')
    startTransition(() => {
      // Navigate to detail page so admin can immediately add notes
      router.push(`/admin/guests/${r.guest_id}`)
    })
  }

  // When a linkable profile is selected, prefill the name
  function handleProfilePick(profileId: string) {
    setLinkedProfileId(profileId)
    if (profileId) {
      const p = linkableProfiles.find((p) => p.id === profileId)
      if (p && !fullName.trim()) setFullName(p.full_name)
    }
  }

  return (
    <>
      <Button
        variant="gold"
        size="sm"
        icon={<Icon icon={Plus} size={16} />}
        onClick={() => setOpen(true)}
      >
        Add guest
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title="Add a guest"
        description="A guest is anyone who stays — they don’t need an account. You can also link to an existing account if they have one."
        dismissible={!busy}
        footer={
          <>
            <Button variant="ghost" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="gold"
              onClick={handleSubmit}
              loading={busy}
              disabled={busy || !fullName.trim()}
            >
              Add &amp; open
            </Button>
          </>
        }
      >
        {error && <div className="fg-msg-error mb-3">{error}</div>}

        <div className="mb-3">
          <label className="fg-label" htmlFor="add-guest-name">
            Name
          </label>
          <input
            id="add-guest-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="fg-input"
            placeholder="e.g. Mike Smith"
            maxLength={200}
            autoFocus
            disabled={busy}
          />
        </div>

        {linkableProfiles.length > 0 && (
          <div className="mb-3">
            <label className="fg-label" htmlFor="add-guest-link">
              Link to account (optional)
            </label>
            <select
              id="add-guest-link"
              value={linkedProfileId}
              onChange={(e) => handleProfilePick(e.target.value)}
              className="fg-input"
              disabled={busy}
              aria-describedby="add-guest-link-help"
            >
              <option value="">— not linked —</option>
              {linkableProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} ({p.role})
                </option>
              ))}
            </select>
            <p id="add-guest-link-help" className="fg-helptext mt-1">
              Only shown for accounts not yet linked. You can link later from
              the guest&apos;s page.
            </p>
          </div>
        )}
      </Dialog>
    </>
  )
}
