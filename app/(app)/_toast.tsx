'use client'

import { useEffect, useRef } from 'react'
import { useToast } from '@/components/ui'

/**
 * @deprecated Use `useToast()` from `@/components/ui` directly:
 *   toast.success('Deleted', { onUndo })
 *
 * Kept as a thin adapter so existing `<Toast message onUndo onDismiss />`
 * call sites render through the shared toast region (same styling,
 * stacking, live-region semantics). It shows one toast when mounted and
 * forwards Undo / dismissal back to the caller.
 */
export default function Toast({
  message,
  onUndo,
  onDismiss,
  dismissAfterMs = 8000,
}: {
  message: string
  onUndo?: () => void
  onDismiss: () => void
  dismissAfterMs?: number
}) {
  const toast = useToast()
  const shown = useRef(false)
  const onUndoRef = useRef(onUndo)
  const onDismissRef = useRef(onDismiss)
  useEffect(() => {
    onUndoRef.current = onUndo
    onDismissRef.current = onDismiss
  }, [onUndo, onDismiss])

  useEffect(() => {
    // Guard against StrictMode's double effect run.
    if (shown.current) return
    shown.current = true
    toast.show({
      message,
      tone: 'success',
      duration: dismissAfterMs,
      onUndo: onUndoRef.current ? () => onUndoRef.current?.() : undefined,
      onDismiss: () => onDismissRef.current(),
    })
  }, [toast, message, dismissAfterMs])

  return null
}
