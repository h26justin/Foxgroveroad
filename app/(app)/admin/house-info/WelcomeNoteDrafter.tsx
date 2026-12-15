'use client'

import { useState, useTransition } from 'react'
import { Button, useToast } from '@/components/ui'
import { draftWelcomeNote, saveArrivalNotes } from './ai-actions'

export type DraftableBooking = { id: string; label: string }

/** Admin-only: draft a personalised welcome note for one booking with AI, edit, then save. */
export function WelcomeNoteDrafter({ bookings }: { bookings: DraftableBooking[] }) {
  const toast = useToast()
  const [bookingId, setBookingId] = useState(bookings[0]?.id ?? '')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [drafting, startDraft] = useTransition()
  const [saving, startSave] = useTransition()

  function draft() {
    setError(null)
    startDraft(async () => {
      const res = await draftWelcomeNote(bookingId).catch(() => ({ ok: false as const, error: 'Something went wrong.' }))
      if (res.ok) setNote(res.note)
      else setError(res.error)
    })
  }

  function save() {
    startSave(async () => {
      const res = await saveArrivalNotes(note).catch(() => ({ ok: false as const, error: 'Something went wrong.' }))
      if (res.ok) toast.success('Saved to arrival notes.')
      else setError(res.error)
    })
  }

  return (
    <section className="fg-card p-6 mb-6 space-y-3" aria-labelledby="welcome-drafter-heading">
      <h2 id="welcome-drafter-heading" className="text-lg" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-ink)' }}>
        Welcome note
      </h2>
      {bookings.length === 0 ? (
        <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
          No upcoming approved bookings to write for.
        </p>
      ) : (
        <>
          <div className="flex gap-2 flex-wrap items-end">
            <div className="flex-1" style={{ minWidth: 200 }}>
              <label htmlFor="welcome-booking" className="fg-label">
                Booking
              </label>
              <select id="welcome-booking" className="fg-input" value={bookingId} onChange={(e) => setBookingId(e.target.value)}>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>
            <Button type="button" variant="gold" size="sm" loading={drafting} disabled={!bookingId} onClick={draft}>
              Draft welcome note with AI
            </Button>
          </div>
          {error && <div className="fg-msg-error">{error}</div>}
          {note && (
            <>
              <label htmlFor="welcome-note" className="fg-label">
                Draft (edit before saving)
              </label>
              <textarea
                id="welcome-note"
                className="fg-input"
                rows={8}
                maxLength={2000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <p className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
                AI draft — check the facts. Saving replaces &ldquo;Other arrival notes&rdquo;, which every arrival packet shows.
              </p>
              <div className="flex gap-2 flex-wrap">
                <Button type="button" size="sm" loading={saving} disabled={!note.trim()} onClick={save}>
                  Save as arrival notes
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    navigator.clipboard?.writeText(note).then(
                      () => toast.success('Copied.'),
                      () => toast.error('Could not copy.'),
                    )
                  }
                >
                  Copy
                </Button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}
