import Image from 'next/image'
import type { Metadata } from 'next'
import { MapPinOff } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'

export const metadata: Metadata = {
  title: 'Page not found · Foxgrove Road',
}

export default function NotFound() {
  return (
    <div className="fg-standalone">
      <div className="fg-logo-tile">
        <Image src="/logo-foxgrove-mark.png" alt="Foxgrove Road" width={92} height={64} priority />
      </div>
      <div className="fg-standalone-card">
        <EmptyState
          icon={MapPinOff}
          headingLevel={1}
          title="We can’t find that page"
          body="The link may be old, or the page may have moved."
          action={<Button href="/">Go to home</Button>}
        />
      </div>
    </div>
  )
}
