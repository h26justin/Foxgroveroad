import { SearchX } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'

/** Shown inside the app shell when a page calls notFound(). */
export default function AppNotFound() {
  return (
    <div style={{ maxWidth: 560, margin: '24px auto' }}>
      <EmptyState
        icon={SearchX}
        headingLevel={1}
        title="Not found"
        body="This item may have been deleted, or the link is out of date."
        action={
          <>
            <Button href="/house">Back to the house</Button>
            <Button href="/" variant="ghost">
              Home
            </Button>
          </>
        }
      />
    </div>
  )
}
