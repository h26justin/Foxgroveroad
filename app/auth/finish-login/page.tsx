'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { buttonClassName, Spinner } from '@/components/ui'

// Supabase puts failures in the URL fragment as
// #error=…&error_code=…&error_description=… (e.g. otp_expired).
// Read it as an external store so it's available on the first client
// render without a setState-in-effect round trip.
function readHashError(): string | null {
  if (typeof window === 'undefined' || !window.location.hash) return null
  const params = new URLSearchParams(window.location.hash.slice(1))
  const err = params.get('error_description') ?? params.get('error')
  return err ? err.replace(/\+/g, ' ') : null
}
const noopSubscribe = () => () => {}

/**
 * Bridge page for the magic-link login flow.
 *
 * The implicit-flow magic link redirects the user here with auth
 * tokens in the URL fragment (#access_token=…&refresh_token=…&type=
 * magiclink&…). On mount, the supabase browser client detects those
 * tokens, persists the session to cookies, and we forward the user
 * into the app.
 *
 * We can't redirect straight to /housekeeping because the request
 * arrives at the server with no session cookies yet — the proxy would
 * bounce the user to /login before the client-side hash detection
 * has a chance to run. /auth/* paths are exempt from that bounce.
 *
 * If the link is invalid or expired, the URL fragment instead
 * contains error keys; we surface that so the user knows the link
 * needs regenerating.
 */
export default function FinishLoginPage() {
  const router = useRouter()
  const [supabase] = useState(() => createClient())
  const hashError = useSyncExternalStore(noopSubscribe, readHashError, () => null)
  const [sessionError, setSessionError] = useState<string | null>(null)
  const errorMsg = hashError ?? sessionError
  const checking = !errorMsg

  useEffect(() => {
    let cancelled = false
    // Surface any error from the URL fragment first.
    if (hashError) return

    // Calling getUser() lets the supabase browser client consume
    // tokens from the URL fragment (detectSessionInUrl is on by
    // default) and persist them to cookies.
    ;(async () => {
      const { data } = await supabase.auth.getUser()
      if (cancelled) return
      if (data.user) {
        router.replace('/housekeeping')
      } else {
        setSessionError('Login link is invalid or has expired.')
      }
    })()

    return () => {
      cancelled = true
    }
  }, [supabase, router, hashError])

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-[420px]">
        <div className="mb-6 text-center">
          <h1 className="text-heading fg-ink">Signing you in…</h1>
        </div>

        <div className="fg-card p-6">
          {checking ? (
            <p className="text-small fg-muted inline-flex items-center gap-2">
              <Spinner />
              One moment…
            </p>
          ) : (
            <div className="text-small fg-ink" role="alert">
              <p className="mb-3">{errorMsg}</p>
              <p
                className="text-meta mb-4 fg-muted"
              >
                Ask an admin to send a fresh login link, then click the new
                one.
              </p>
              <Link href="/login" className={buttonClassName({ variant: 'ghost' })}>
                Back to sign in
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
