'use client'

import { useState } from 'react'
import { Check, Copy, RefreshCw } from 'lucide-react'
import { Button, Icon, useConfirm, useToast } from '@/components/ui'
import { regenerateCalendarToken } from './actions'

type Props = {
  feedUrl: string | null
}

export default function CalendarFeedSection({ feedUrl }: Props) {
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const confirm = useConfirm()
  const toast = useToast()

  async function handleCopy() {
    if (!feedUrl) return
    try {
      await navigator.clipboard.writeText(feedUrl)
      setCopied(true)
      toast.success('Calendar URL copied')
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard API not available — fall back to a select-all hint
      const input = document.getElementById('calendar-feed-url') as HTMLInputElement | null
      input?.select()
    }
  }

  async function handleRegenerate() {
    const ok = await confirm({
      title: 'Rotate your calendar URL?',
      body: 'Any calendar app subscribed to the current URL will stop syncing until you re-subscribe with the new URL.',
      confirmLabel: 'Generate new URL',
      tone: 'danger',
    })
    if (!ok) return
    setBusy(true)
    try {
      // Server action redirects on success, so this rarely returns.
      await regenerateCalendarToken()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="fg-card p-6 space-y-4" aria-labelledby="settings-calendar">
      <h2 id="settings-calendar" className="fg-section-title" style={{ marginBottom: 0 }}>
        Calendar feed
      </h2>
      <p className="text-small fg-muted">
        Subscribe to your approved Foxgrove bookings in Apple Calendar, Google Calendar, or Outlook. Add this URL as a
        new calendar subscription — the app will refresh it on its own schedule.
      </p>

      {feedUrl ? (
        <>
          <div className="flex gap-2 items-stretch">
            <label htmlFor="calendar-feed-url" className="fg-sr-only">
              Calendar feed URL
            </label>
            <input
              id="calendar-feed-url"
              type="text"
              readOnly
              value={feedUrl}
              className="fg-input flex-1 fg-mono text-meta"
              onFocus={(e) => e.currentTarget.select()}
            />
            <Button variant="ghost" onClick={handleCopy} icon={<Icon icon={copied ? Check : Copy} size={16} />}>
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <details>
            <summary className="text-small cursor-pointer fg-muted py-2">Trouble? Rotate the URL</summary>
            <div className="mt-2 space-y-3">
              <p className="text-small fg-muted">
                If this URL has leaked or you want a fresh one, you can generate a new one. The old URL stops working
                immediately.
              </p>
              <Button
                variant="ghost"
                loading={busy}
                onClick={handleRegenerate}
                icon={<Icon icon={RefreshCw} size={16} />}
              >
                Generate new URL
              </Button>
            </div>
          </details>
        </>
      ) : (
        <p className="text-small fg-muted">No calendar token yet — refresh in a moment.</p>
      )}
    </section>
  )
}
