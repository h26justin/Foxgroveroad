'use client'

import { useSyncExternalStore, type ReactNode } from 'react'
import { CircleCheck, Share } from 'lucide-react'
import { Icon } from '@/components/ui'

type Platform = 'ios' | 'android' | 'desktop'

type NavigatorExtras = Navigator & { maxTouchPoints?: number; standalone?: boolean }

/** "<platform>|<installed 0/1>" — a primitive so the snapshot is stable. */
function readPlatform(): string {
  const nav = navigator as NavigatorExtras
  const ua = nav.userAgent || ''
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    // iPadOS 13+ identifies as Mac; check touch points to disambiguate
    (nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1)
  const isAndroid = /Android/.test(ua)
  const platform: Platform = isIOS ? 'ios' : isAndroid ? 'android' : 'desktop'
  // iOS sets navigator.standalone (legacy); modern browsers expose
  // display-mode media query.
  const installed = window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true
  return `${platform}|${installed ? 1 : 0}`
}

const noopSubscribe = () => () => {}

/**
 * Platform-aware "Install on home screen" instructions. iOS users get
 * Share-sheet-add-to-home-screen steps. Android Chrome shows the install
 * button when available. Desktop visitors get a "open this on your
 * phone" prompt.
 *
 * If the app is already running standalone, shows a confirmation.
 *
 * Detection runs on the client only (server snapshot is null); no
 * rerender on resize. Good enough for a settings-page card.
 */
export default function InstallSection() {
  const snapshot = useSyncExternalStore(noopSubscribe, readPlatform, () => null)

  // Initial render: don't flicker between states. Show nothing until
  // we know what to display.
  if (!snapshot) {
    return (
      <Card>
        <p className="text-small fg-muted">Loading…</p>
      </Card>
    )
  }

  const [platform, installedFlag] = snapshot.split('|') as [Platform, string]

  if (installedFlag === '1') {
    return (
      <Card>
        <div className="text-small flex items-center gap-2 fg-tone-green">
          <Icon icon={CircleCheck} size={20} />
          <span>Foxgrove is installed and running as an app.</span>
        </div>
      </Card>
    )
  }

  if (platform === 'ios') {
    return (
      <Card>
        <p className="text-small mb-4 fg-muted">
          Adds a Foxgrove icon to your iPhone home screen. The app opens full-screen, just like a regular app.
        </p>
        <ol className="text-small space-y-3 fg-ink list-decimal pl-5">
          <li>
            <strong>Open this page in Safari</strong>
            <span className="block text-meta mt-1 fg-muted">
              Other browsers (Chrome on iOS) can&rsquo;t install web apps.
            </span>
          </li>
          <li>
            Tap the <strong>Share</strong> button{' '}
            <Icon icon={Share} size={16} label="Share" className="inline-block align-text-bottom" /> at the bottom
            of Safari
          </li>
          <li>
            Scroll down and tap <strong>Add to Home Screen</strong>
          </li>
          <li>
            Tap <strong>Add</strong> in the top right
          </li>
        </ol>
      </Card>
    )
  }

  if (platform === 'android') {
    return (
      <Card>
        <p className="text-small mb-4 fg-muted">
          Adds a Foxgrove icon to your Android home screen. The app opens full-screen.
        </p>
        <ol className="text-small space-y-3 fg-ink list-decimal pl-5">
          <li>Open Chrome&rsquo;s menu (three dots, top right)</li>
          <li>
            Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>
          </li>
          <li>Confirm</li>
        </ol>
      </Card>
    )
  }

  // Desktop
  return (
    <Card>
      <p className="text-small fg-muted">
        Open this site on your phone (iPhone Safari or Android Chrome) to install it as an app on your home screen.
        The link is <strong>foxgroveroad.vercel.app</strong>.
      </p>
    </Card>
  )
}

function Card({ children }: { children: ReactNode }) {
  return (
    <section className="fg-card p-6" aria-labelledby="settings-install">
      <h2 id="settings-install" className="fg-section-title">
        Install on home screen
      </h2>
      {children}
    </section>
  )
}
