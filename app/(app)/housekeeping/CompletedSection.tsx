'use client'

import { useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { Icon } from '@/components/ui'
import { CompletionPhotoSlot } from './CompletionPhoto'
import type { Completion } from './types'

/** Collapsible "Completed today" list for a room, with per-row Undo. */
export default function CompletedSection({
  completions,
  canUndo,
  currentUserId,
  isAdmin,
  onUndo,
}: {
  completions: Completion[]
  canUndo: boolean
  currentUserId: string
  isAdmin: boolean
  onUndo: (completion: Completion) => void
}) {
  const [expanded, setExpanded] = useState(false)
  return (
    <div className="fg-completed-section">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="fg-completed-header"
        aria-expanded={expanded}
      >
        <span className={`fg-room-chevron${expanded ? ' is-open' : ''}`} aria-hidden>
          <Icon icon={ChevronRight} size={12} />
        </span>
        <span>Completed today</span>
        <span className="fg-completed-count">{completions.length}</span>
      </button>
      {expanded && (
        <div className="px-3 pb-3 pt-1 space-y-1">
          {completions.map((c) => {
            const time = new Date(c.completed_at).toLocaleTimeString('en-GB', {
              hour: '2-digit',
              minute: '2-digit',
            })
            // Admins can undo anyone's tick; cleaners their own (RLS agrees).
            const allowedToUndo = canUndo && (isAdmin || c.completed_by === currentUserId)
            return (
              <div key={c.id} className="fg-completed-row" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="fg-completed-check" aria-hidden>
                  <Icon icon={Check} size={14} />
                </span>
                <span className="fg-completed-name" style={{ flex: 1 }}>
                  {c.task_templates?.name ?? '(deleted task)'}
                </span>
                <span className="fg-completed-time">{time}</span>
                <CompletionPhotoSlot completionId={c.id} taskKind={c.task_templates?.task_kind} />
                {allowedToUndo && (
                  <button
                    type="button"
                    onClick={() => onUndo(c)}
                    className="fg-btn-ghost"
                    style={{ width: 'auto', padding: '2px 8px', fontSize: 11, color: 'var(--color-muted)' }}
                    title="Untick this completion"
                  >
                    Undo
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
