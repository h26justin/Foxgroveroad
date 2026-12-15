'use client'

import { useState, useTransition } from 'react'
import { Check, RefreshCw, Share2 } from 'lucide-react'
import { rotateArrivalToken } from '@/app/arrival/actions'
import { Button, Icon, useConfirm, useToast } from '@/components/ui'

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
  const [pending, startTransition] = useTransition()
  const toast = useToast()
  const confirm = useConfirm()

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
    toast.success('Arrival link copied')
    setTimeout(() => setState('idle'), 1500)
  }

  async function handleRotate() {
    if (!requestId) return
    const ok = await confirm({
      title: 'Create a new arrival link?',
      body: 'The old link will stop working for anyone who has it.',
      confirmLabel: 'Create new link',
      tone: 'danger',
    })
    if (!ok) return
    startTransition(async () => {
      const res = await rotateArrivalToken(requestId)
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      setToken(res.token)
      setState('rotated')
      setTimeout(() => setState('idle'), 2000)
    })
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={handleClick}
        title="Copy a shareable link to the arrival info for this booking"
        icon={<Icon icon={state === 'idle' ? Share2 : Check} size={16} />}
      >
        {state === 'copied'
          ? 'Copied'
          : state === 'rotated'
            ? 'New link ready — tap to copy'
            : 'Share arrival link'}
      </Button>
      {canRotate && requestId && (
        <Button
          variant="ghost"
          size="sm"
          onClick={handleRotate}
          loading={pending}
          title="Invalidate the current arrival link and create a new one"
          icon={<Icon icon={RefreshCw} size={16} />}
        >
          Rotate link
        </Button>
      )}
    </>
  )
}
