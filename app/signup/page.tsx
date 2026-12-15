import Image from 'next/image'
import Link from 'next/link'
import { signup } from './actions'
import { Sparkles } from 'lucide-react'
import { Icon, SubmitButton } from '@/components/ui'

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const params = await searchParams

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-[420px]">
        {/* Logo + welcome panel — gold tinted for signup */}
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
          <p className="mt-3 text-label font-semibold tracking-wider fg-tone-gold inline-flex items-center gap-1.5">
            <Icon icon={Sparkles} size={14} />
            Welcome — set up your account
          </p>
        </div>

        {/* Card with gold border */}
        <div
          className="fg-card-elevated"
          style={{ borderColor: 'var(--color-gold-border)' }}
        >
          <div className="mb-1 flex items-center gap-2.5">
            <span className="fg-dot fg-tone-gold" aria-hidden="true" />
            <h1 className="text-title">Create your account</h1>
          </div>
          <p className="mb-6 text-small fg-muted">
            You&rsquo;ll be able to request rooms and see who&rsquo;s staying.
          </p>

          <form action={signup} className="space-y-5">
            <div>
              <label htmlFor="full_name" className="fg-label">Full name</label>
              <input
                id="full_name"
                name="full_name"
                type="text"
                autoComplete="name"
                required
                className="fg-input"
              />
            </div>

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
                autoComplete="new-password"
                minLength={6}
                aria-describedby="password-help"
                required
                className="fg-input"
              />
              <p id="password-help" className="fg-helptext">At least 6 characters.</p>
            </div>

            {params.error && (
              <div className="fg-msg-error">{params.error}</div>
            )}

            <SubmitButton variant="gold" block size="lg">
              Create account
            </SubmitButton>
          </form>
        </div>

        <p className="mt-5 text-center text-small fg-muted">
          Already have an account?{' '}
          <Link href="/login" className="fg-link font-semibold">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
