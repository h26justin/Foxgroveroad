'use client'

import { useState, useTransition } from 'react'
import { Megaphone, X } from 'lucide-react'
import { Button, Icon } from '@/components/ui'
import { dismissAnnouncement } from './admin/announcements/actions'

type Props = {
  id: string
  body: string
  dismissible: boolean
}

export default function AnnouncementBanner({ id, body, dismissible }: Props) {
  const [hidden, setHidden] = useState(false)
  const [pending, startTransition] = useTransition()

  if (hidden) return null

  function onDismiss() {
    // Optimistic hide so the user gets immediate feedback even if the
    // round-trip to record the dismissal is slow.
    setHidden(true)
    startTransition(async () => {
      await dismissAnnouncement(id)
    })
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full"
      style={{
        background: 'var(--color-warn-soft)',
        borderBottom: '1px solid var(--color-border)',
      }}
    >
      <div className="max-w-6xl mx-auto px-4 md:px-8 flex items-center gap-3 text-small">
        <Icon icon={Megaphone} size={18} className="fg-tone-amber shrink-0" />
        <div className="flex-1 fg-ink py-2.5">{body}</div>
        {dismissible && (
          <Button
            variant="subtle"
            iconOnly
            onClick={onDismiss}
            disabled={pending}
            aria-label="Dismiss announcement"
            className="shrink-0"
          >
            <Icon icon={X} size={18} />
          </Button>
        )}
      </div>
    </div>
  )
}
