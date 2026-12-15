import Image from 'next/image'
import Link from 'next/link'
import { login } from './actions'
import { SubmitButton } from '@/components/ui'

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string; password_updated?: string }>
}) {
  const params = await searchParams

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-[420px]">
        {/* Logo */}
        <div className="mb-6 text-center">
          <Image
            src="/logo-foxgrove.png"
            alt="34 Foxgrove"
            width={240}
            height={193}
            priority
            className="mx-auto"
            style={{ display: 'block' }}
          />
          <p className="mt-3 text-meta fg-muted">
            House operations
          </p>
        </div>

        {/* Card */}
        <div className="fg-card-elevated">
          <div className="mb-1 flex items-center gap-2.5">
            <span className="fg-dot fg-tone-green" aria-hidden="true" />
            <h1 className="text-title">Sign in to your account</h1>
          </div>
          <p className="mb-6 text-small fg-muted">
            Welcome back.
          </p>

          <form action={login} className="space-y-5">
            {params.next && <input type="hidden" name="next" value={params.next} />}

            <div>
              <label htmlFor="email" className="fg-label">Email</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                className="fg-input"
              />
            </div>

            <div>
              <label htmlFor="password" className="fg-label">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="fg-input"
              />
            </div>

            {params.password_updated && (
              <div className="fg-msg-success">
                Password updated. Sign in with your new password.
              </div>
            )}

            {params.error && (
              <div className="fg-msg-error">{params.error}</div>
            )}

            <SubmitButton block size="lg">
              Sign in
            </SubmitButton>
          </form>
        </div>

        <p className="mt-5 text-center text-small fg-muted">
          New here?{' '}
          <Link href="/signup" className="fg-link font-semibold">
            Create one
          </Link>
        </p>
      </div>
    </div>
  )
}
