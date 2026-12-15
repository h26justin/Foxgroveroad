import Image from 'next/image'
import { redirect } from 'next/navigation'
import { getCurrentProfile } from '@/lib/auth'
import { landingPathFor } from '@/lib/landing'
import LogoutButton from './LogoutButton'
import { Hourglass } from 'lucide-react'
import { Icon } from '@/components/ui'

/**
 * Holding page shown to users with role='pending'. Self-signups land
 * here until an admin approves them on the Team page (sets their role
 * to family/cleaner/admin) or rejects them (soft-deletes their account
 * via the v29 deleteUser flow).
 *
 * Anyone NOT pending who lands here is redirected to their normal
 * landing page — saves them a confusing detour if they bookmark this
 * URL or visit it after being approved.
 */
export default async function AwaitingApprovalPage() {
  const profile = await getCurrentProfile()
  if (!profile) redirect('/login')
  if (profile.role !== 'pending') redirect(landingPathFor(profile.role))

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-[460px]">
        <div className="mb-6 text-center">
          <Image
            src="/logo-foxgrove.png"
            alt="Foxgrove Road"
            width={200}
            height={161}
            priority
            className="mx-auto"
            style={{ display: 'block' }}
          />
        </div>

        <div className="fg-card-elevated p-6">
          <span className="fg-icon-chip mb-3" aria-hidden="true">
            <Icon icon={Hourglass} size={20} />
          </span>
          <h1 className="text-heading mb-3 fg-ink">Awaiting approval</h1>
          <p
            className="text-small mb-4 fg-ink"
          >
            Thanks for signing up, {profile.full_name?.split(' ')[0] ?? 'there'}.
            An admin needs to approve your account before you can access the
            house calendar and bookings.
          </p>
          <p
            className="text-small mb-6 fg-muted"
          >
            You&rsquo;ll get an email once you&rsquo;re in — just sign back in
            any time and you&rsquo;ll be let through.
          </p>

          <LogoutButton />
        </div>
      </div>
    </div>
  )
}
