'use client'

import './globals.css'

/**
 * Last-resort boundary: replaces the root layout, so it must render
 * its own <html>/<body>. Kept dependency-free (system fonts, plain
 * elements) because whatever broke may be the shared components.
 */
export default function GlobalError({
  error,
  unstable_retry,
  reset,
}: {
  error: Error & { digest?: string }
  unstable_retry?: () => void
  reset?: () => void
}) {
  const retry = unstable_retry ?? reset
  return (
    <html lang="en-GB">
      <body>
        <title>Something went wrong · Foxgrove Road</title>
        <div className="fg-standalone">
          <div className="fg-standalone-card">
            <div className="fg-empty">
              <h1 className="fg-empty-title">Foxgrove Road hit a problem</h1>
              <p className="fg-empty-body">
                The app couldn&rsquo;t start properly. Try again, or reopen it in a minute.
              </p>
              {error.digest && <p className="fg-digest">Ref: {error.digest}</p>}
              <div className="fg-empty-action">
                {retry && (
                  <button type="button" className="fg-button fg-button--primary fg-button--md" onClick={() => retry()}>
                    Try again
                  </button>
                )}
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full reload is intended here */}
                <a href="/" className="fg-button fg-button--ghost fg-button--md">
                  Go to home
                </a>
              </div>
            </div>
          </div>
        </div>
      </body>
    </html>
  )
}
