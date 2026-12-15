'use client'

import { useRef, useState, type PointerEvent } from 'react'
import { X } from 'lucide-react'
import { Icon } from '@/components/ui'

/**
 * A guest pill in the panel's bed grid. Drag to move between beds; a short
 * tap switches to inline rename (Enter/blur commits, Esc cancels); × removes.
 */
export default function PanelPill({
  bookingId,
  name,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onRename,
  onRemove,
}: {
  bookingId: string
  name: string
  onPointerDown: (e: PointerEvent, id: string, name: string) => void
  onPointerMove: (e: PointerEvent) => void
  onPointerUp: (e: PointerEvent) => void
  onRename: (id: string, newName: string) => void
  onRemove: (id: string, name: string) => void
}) {
  const startRef = useRef<{ x: number; y: number; t: number } | null>(null)
  const movedRef = useRef(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(name)

  function commit() {
    setEditing(false)
    const next = draft.trim()
    if (next && next !== name) onRename(bookingId, next)
  }

  if (editing) {
    return (
      <div className="fg-panel-pill" style={{ padding: 0 }}>
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commit()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              setEditing(false)
              setDraft(name)
            }
          }}
          maxLength={200}
          aria-label="Rename guest"
          style={{
            border: 'none',
            background: 'transparent',
            font: 'inherit',
            color: 'inherit',
            outline: 'none',
            padding: '4px 8px',
            minWidth: 80,
            width: `${Math.max(draft.length, name.length, 4) + 1}ch`,
          }}
        />
      </div>
    )
  }

  return (
    <div
      className="fg-panel-pill"
      onPointerDown={(e) => {
        startRef.current = { x: e.clientX, y: e.clientY, t: Date.now() }
        movedRef.current = false
        onPointerDown(e, bookingId, name)
      }}
      onPointerMove={(e) => {
        const s = startRef.current
        if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 6) movedRef.current = true
        onPointerMove(e)
      }}
      onPointerUp={(e) => {
        const s = startRef.current
        const wasTap = s && !movedRef.current && Date.now() - s.t < 300
        startRef.current = null
        onPointerUp(e)
        if (wasTap) {
          setDraft(name)
          setEditing(true)
        }
      }}
    >
      <span className="fg-panel-pill-name">{name}</span>
      <button
        type="button"
        // Keep the press on this button: the pill captures the pointer for
        // drag and would otherwise turn the tap into a rename.
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          onRemove(bookingId, name)
        }}
        className="fg-panel-pill-remove"
        aria-label={`Remove ${name}`}
      >
        <Icon icon={X} size={12} />
      </button>
    </div>
  )
}
