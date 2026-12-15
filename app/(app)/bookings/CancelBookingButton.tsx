'use client'

import { useRef } from 'react'
import { Button, useConfirm } from '@/components/ui'

export default function CancelBookingButton({
  requestId,
  isApproved,
}: {
  requestId: string
  isApproved: boolean
}) {
  const formRef = useRef<HTMLFormElement>(null)
  const confirm = useConfirm()

  return (
    <form
      ref={formRef}
      action={`/bookings/${requestId}/cancel`}
      method="POST"
      onSubmit={async (e) => {
        e.preventDefault()
        const ok = await confirm({
          title: isApproved ? 'Cancel this approved booking?' : 'Cancel this booking request?',
          body: isApproved ? 'Your bed assignments will be released.' : undefined,
          confirmLabel: 'Cancel booking',
          cancelLabel: 'Keep it',
          tone: 'danger',
        })
        // form.submit() skips the submit event, so this doesn't loop.
        if (ok) formRef.current?.submit()
      }}
    >
      <Button type="submit" variant="danger" size="sm" title="Cancel this booking">
        Cancel
      </Button>
    </form>
  )
}
