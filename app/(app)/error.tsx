'use client'

import { useEffect } from 'react'
import { RotateCcw, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Icon } from '@/components/ui/Icon'

/**
 * Error boundary for every authed page. Renders inside the app shell,
 * so the nav stays usable and people can go somewhere else.
 */
export default function AppError({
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
    <div style={{ maxWidth: 560, margin: '24px auto' }}>
      <EmptyState
        icon={TriangleAlert}
        tone="danger"
        headingLevel={1}
        title="Something went wrong"
        body={
          <>
            This page couldn&rsquo;t load. It&rsquo;s usually a blip in the connection &mdash; try
            again, and if it keeps happening let the admin know.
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
  )
}
