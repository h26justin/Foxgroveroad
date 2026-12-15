import Image from 'next/image'
import type { Metadata } from 'next'
import { WifiOff } from 'lucide-react'
import { EmptyState } from '@/components/ui/EmptyState'
import RetryButton from './RetryButton'

export const metadata: Metadata = {
  title: 'Offline · Foxgrove Road',
}

// Fully static: the service worker precaches this page and serves it
// when a navigation fails with no network.
export const dynamic = 'force-static'

export default function OfflinePage() {
  return (
    <div className="fg-standalone">
      <div className="fg-logo-tile">
        <Image src="/logo-foxgrove.png" alt="Foxgrove Road" width={150} height={121} priority />
      </div>
      <div className="fg-standalone-card">
        <EmptyState
          icon={WifiOff}
          headingLevel={1}
          title="You’re offline"
          body="Foxgrove Road needs a connection to load fresh information. Check your Wi-Fi or mobile data — we’ll take you back as soon as you’re online."
          action={<RetryButton />}
        />
      </div>
    </div>
  )
}
