'use client'

import { useState, useTransition } from 'react'
import { rotateArrivalToken } from '@/app/arrival/actions'

export default function ArrivalLinkButton({
  token: initialToken,
  requestId,
  canRotate = false,
}: {
  token: string
  /** booking_requests.id — required for the admin "Rotate link" button. */
  requestId?: string
  /** Show the admin-only "Rotate link" button (server re-checks role). */
  canRotate?: boolean
}) {
  const [token, setToken] = useState(initialToken)
  const [state, setState] = useState<'idle' | 'copied' | 'rotated'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  async function handleClick() {
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    const url = `${origin}/arrival/${token}`
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      // No clipboard — fallback: open in a new tab so they can copy
      // from the address bar.
      window.open(url, '_blank', 'noopener,noreferrer')
      return
    }
    setState('copied')
    setTimeout(() => setState('idle'), 1500)
  }

  function handleRotate() {
    if (!requestId) return
    if (
      !window.confirm(
        'Create a new arrival link? The old link will stop working for anyone who has it.',
      )
    ) {
      return
    }
    setError(null)
    startTransition(async () => {
      const res = await rotateArrivalToken(requestId)
      if (!res.ok) {
        setError(res.error)
        return
      }
      setToken(res.token)
      setState('rotated')
      setTimeout(() => setState('idle'), 2000)
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="fg-btn-ghost text-xs"
        style={{ width: 'auto', padding: '6px 12px' }}
        title="Copy a shareable link to the arrival info for this booking"
      >
        {state === 'copied'
          ? '✓ Copied'
          : state === 'rotated'
            ? '✓ New link ready — tap to copy'
            : '📋 Share arrival link'}
      </button>
      {canRotate && requestId && (
        <button
          type="button"
          onClick={handleRotate}
          disabled={pending}
          className="fg-btn-ghost text-xs"
          style={{ width: 'auto', padding: '6px 12px' }}
          title="Invalidate the current arrival link and create a new one"
        >
          {pending ? 'Rotating…' : '↻ Rotate link'}
        </button>
      )}
      {error && (
        <span role="alert" className="text-xs" style={{ color: 'var(--color-danger, #b42318)' }}>
          {error}
        </span>
      )}
    </>
  )
}
