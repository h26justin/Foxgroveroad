'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { CircleCheck } from 'lucide-react'
import { Button, Icon, Spinner } from '@/components/ui'

/**
 * The page Supabase's password reset email links to (via the
 * /auth/callback route which exchanges the recovery code for a
 * session). The user is signed in by the time they reach this page.
 *
 * They type a new password; we call updateUser. Sign them out and
 * redirect to /login afterwards so the next sign-in uses the new
 * password fresh.
 */
export default function UpdatePasswordPage() {
  const router = useRouter()
  const [supabase] = useState(() => createClient())

  const [authChecked, setAuthChecked] = useState(false)
  const [authedAs, setAuthedAs] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  // On mount, confirm we have a session. If not, the link expired or
  // the user is here directly without going through the email flow.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const { data } = await supabase.auth.getUser()
      if (cancelled) return
      setAuthedAs(data.user?.email ?? null)
      setAuthChecked(true)
    })()
    return () => {
      cancelled = true
    }
  }, [supabase])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setError('Passwords don\'t match.')
      return
    }
    setBusy(true)
    const { error: updateErr } = await supabase.auth.updateUser({ password })
    if (updateErr) {
      setError(updateErr.message)
      setBusy(false)
      return
    }
    // Sign out so the next session uses the new password fresh.
    await supabase.auth.signOut()
    setDone(true)
    setBusy(false)
    setTimeout(() => router.replace('/login?password_updated=1'), 1500)
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-[420px]">
        <div className="mb-6 text-center">
          <h1 className="text-heading fg-ink">Set a new password</h1>
        </div>

        <div className="fg-card p-6">
          {!authChecked ? (
            <p className="text-small fg-muted inline-flex items-center gap-2">
              <Spinner />
              Loading…
            </p>
          ) : !authedAs ? (
            <div className="text-small fg-ink" role="alert">
              <p className="mb-3">
                The reset link is invalid or has expired.
              </p>
              <p
                className="text-meta fg-muted"
              >
                Ask an admin to send a new reset email, then click the
                fresh link.
              </p>
            </div>
          ) : done ? (
            <div className="text-small flex items-center gap-2 fg-tone-green" role="status">
              <Icon icon={CircleCheck} size={20} />
              <span>Password updated. Redirecting to login…</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <p
                className="text-small mb-4 fg-muted"
              >
                You&rsquo;re updating the password for{' '}
                <strong className="fg-ink">
                  {authedAs}
                </strong>
                .
              </p>

              {error && <div className="fg-msg-error mb-3">{error}</div>}

              <div className="mb-3">
                <label className="fg-label" htmlFor="pw">
                  New password
                </label>
                <input
                  id="pw"
                  type="password"
                  required
                  autoFocus
                  minLength={8}
                  aria-describedby="pw-help"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="fg-input"
                  disabled={busy}
                />
                <p id="pw-help" className="fg-helptext mt-1">
                  At least 8 characters.
                </p>
              </div>

              <div className="mb-4">
                <label className="fg-label" htmlFor="confirm">
                  Confirm new password
                </label>
                <input
                  id="confirm"
                  type="password"
                  required
                  minLength={8}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="fg-input"
                  disabled={busy}
                />
              </div>

              <Button type="submit" variant="gold" block loading={busy} disabled={busy}>
                Update password
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
