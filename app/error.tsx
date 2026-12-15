'use client'

import { useEffect } from 'react'
import { RotateCcw, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Icon } from '@/components/ui/Icon'

/** Error boundary for public pages (login, signup, arrival …). */
export default function RootError({
  error,
  unstable_retry,
  reset,
}: {
  error: Error & { digest?: string }
  unstable_retry?: () => void
  reset?: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  const retry = unstable_retry ?? reset

  return (
    <div className="fg-standalone">
      <div className="fg-standalone-card">
        <EmptyState
          icon={TriangleAlert}
          tone="danger"
          headingLevel={1}
          title="Something went wrong"
          body={
            <>
              Please try again in a moment.
              {error.digest && (
                <span className="fg-digest" style={{ display: 'block', marginTop: 10 }}>
                  Ref: {error.digest}
                </span>
              )}
            </>
          }
          action={
            <>
              {retry && (
                <Button onClick={() => retry()} icon={<Icon icon={RotateCcw} size={18} />}>
                  Try again
                </Button>
              )}
              <Button href="/" variant="ghost">
                Go to home
              </Button>
            </>
          }
        />
      </div>
    </div>
  )
}
