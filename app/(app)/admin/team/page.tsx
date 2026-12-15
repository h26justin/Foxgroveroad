import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { setUserRole, toggleCleanerActive, linkCleanerProfile } from './actions'
import InvitePersonForm from './InvitePersonForm'
import UserActionsRow from './UserActionsRow'
import PendingUserRow from './PendingUserRow'
import { ArrowRight } from 'lucide-react'
import { Button, Icon, PageHeader, SubmitButton } from '@/components/ui'

type AuthUserExtras = { banned_until?: string | null; last_sign_in_at?: string | null }
type CleanerRow = {
  id: string
  name: string
  is_active: boolean
  profile_id: string | null
  profiles: { full_name: string | null } | null
}

export default async function AdminTeamPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>
}) {
  const [me, sp, supabase] = await Promise.all([
    requireAdmin(),
    searchParams,
    createClient(),
  ])
  const { saved, error } = sp

  const [profilesRes, cleanersRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, role, phone, created_at')
      .eq('is_deleted', false)
      .order('created_at', { ascending: true }),
    supabase
      .from('cleaners')
      .select(
        'id, name, is_active, profile_id, profiles:profiles!cleaners_profile_id_fkey(full_name)'
      )
      .order('name'),
  ])
  const profiles = profilesRes.data
  const cleaners = cleanersRes.data

  // Enrich profiles with email + last_sign_in_at + banned state from
  // auth.users (only readable via service-role admin client).
  // Server component: read the clock once per request.
  const nowMs = new Date().getTime()
  const authMeta = new Map<
    string,
    { email: string | null; lastSignIn: string | null; banned: boolean }
  >()
  try {
    const admin = createAdminClient()
    // listUsers is paginated; default is 50 per page which is plenty
    // for this house. Bump perPage if you ever invite more.
    const { data: usersPage } = await admin.auth.admin.listUsers({
      perPage: 200,
    })
    for (const u of usersPage?.users ?? []) {
      const extra = u as typeof u & AuthUserExtras
      const banned = !!extra.banned_until && new Date(extra.banned_until).getTime() > nowMs
      authMeta.set(u.id, {
        email: u.email ?? null,
        lastSignIn: extra.last_sign_in_at ?? null,
        banned,
      })
    }
  } catch (err) {
    // If the admin client throws (missing service role key, etc.) we
    // still render the page with the data we have. The action buttons
    // will explain themselves with a missing-email tooltip.
    console.error('Failed to load auth metadata:', err)
  }

  // Split profiles by role: pending users get their own section above
  // the main people list (v30).
  const pendingProfiles = (profiles ?? []).filter((p) => p.role === 'pending')
  const activeProfiles = (profiles ?? []).filter((p) => p.role !== 'pending')

  // Profiles that could potentially be linked to a cleaner record
  const linkableProfiles = activeProfiles.filter(
    (p) => p.role === 'cleaner' || p.role === 'family'
  )

  function fmtRelative(iso: string | null): string {
    if (!iso) return 'never'
    const ms = nowMs - new Date(iso).getTime()
    const days = Math.floor(ms / 86400000)
    if (days < 1) return 'today'
    if (days === 1) return 'yesterday'
    if (days < 7) return `${days}d ago`
    if (days < 30) return `${Math.floor(days / 7)}w ago`
    if (days < 365) return `${Math.floor(days / 30)}mo ago`
    return `${Math.floor(days / 365)}y ago`
  }

  return (
    <div>
      <PageHeader
        eyebrow="Admin"
        title="Team"
        description="Manage who has access and what role they have."
        actions={
          <Button href="/admin/features" variant="ghost" size="sm" iconRight={<Icon icon={ArrowRight} size={16} />}>
            Features
          </Button>
        }
      />

      {saved && (
        <div className="fg-msg-success mb-6">
          {saved === '1' ? 'Saved.' : saved}
        </div>
      )}
      {error && <div className="fg-msg-error mb-6">{error}</div>}

      <InvitePersonForm />

      {/* Pending approvals (v30) ----------------------------------- */}
      {pendingProfiles.length > 0 && (
        <section className="mb-12">
          <h2 className="fg-section-title">
            <span>Awaiting approval</span>
            <span className="fg-section-title-meta">{pendingProfiles.length}</span>
          </h2>
          <p
            className="text-meta mb-4 fg-muted"
          >
            People who signed up themselves. They can&rsquo;t see anything in
            the app until you approve them. Reject if you don&rsquo;t recognise
            the name — it removes them from the list and frees the email.
          </p>
          <div className="space-y-3">
            {pendingProfiles.map((p) => {
              const meta = authMeta.get(p.id) ?? {
                email: null,
                lastSignIn: null,
                banned: false,
              }
              return (
                <PendingUserRow
                  key={p.id}
                  profileId={p.id}
                  fullName={p.full_name}
                  email={meta.email}
                  signedUpAt={p.created_at}
                />
              )
            })}
          </div>
        </section>
      )}

      {/* People */}
      <section className="mb-12">
        <h2 className="fg-section-title">People with accounts</h2>
        <div className="space-y-3">
          {activeProfiles.map((p) => {
            const meta = authMeta.get(p.id) ?? {
              email: null,
              lastSignIn: null,
              banned: false,
            }
            const isMe = p.id === me.id
            return (
              <div
                key={p.id}
                className={`fg-card p-5${meta.banned ? ' fg-card-accent-red' : ''}`}
              >
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lead fg-ink">{p.full_name}</h3>
                      {isMe && (
                        <span className="fg-pill fg-pill-blue">you</span>
                      )}
                      {meta.banned && (
                        <span className="fg-pill fg-pill-solid-red">disabled</span>
                      )}
                    </div>
                    <div
                      className="text-meta mt-1 fg-muted"
                    >
                      {p.role}
                      {meta.email && ` · ${meta.email}`}
                      {p.phone && ` · ${p.phone}`}
                    </div>
                    <div
                      className="text-meta mt-1 fg-muted"
                    >
                      Last signed in: {fmtRelative(meta.lastSignIn)}
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-3">
                    {!isMe && (
                      <form
                        action={setUserRole}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="hidden"
                          name="profile_id"
                          value={p.id}
                        />
                        <select
                          name="role"
                          aria-label={`Role for ${p.full_name}`}
                          defaultValue={p.role}
                          className="fg-input text-small"
                          style={{ padding: '6px 10px', minWidth: 110 }}
                        >
                          <option value="family">family</option>
                          <option value="cleaner">cleaner</option>
                          <option value="admin">admin</option>
                        </select>
                        <SubmitButton variant="ghost" size="sm">
                          Update
                        </SubmitButton>
                      </form>
                    )}
                    <UserActionsRow
                      profileId={p.id}
                      fullName={p.full_name}
                      email={meta.email}
                      isMe={isMe}
                      isBanned={meta.banned}
                    />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Cleaners */}
      <section>
        <h2 className="fg-section-title">Cleaners (rota names)</h2>
        <p
          className="text-meta mb-4 fg-muted"
        >
          These names appear on cleaning schedules. Once a cleaner signs up,
          link them to their account so they can access the cleaner view.
        </p>
        <div className="space-y-3">
          {((cleaners ?? []) as unknown as CleanerRow[]).map((c) => (
            <div key={c.id} className="fg-card p-5">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h3 className="text-lead fg-ink">{c.name}</h3>
                  <div
                    className="text-meta mt-1 fg-muted"
                  >
                    {c.profile_id
                      ? `linked to: ${c.profiles?.full_name ?? '—'}`
                      : 'not linked to an account yet'}
                    {' · '}
                    {c.is_active ? 'active' : 'inactive'}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <form action={linkCleanerProfile} className="flex gap-2">
                    <input type="hidden" name="cleaner_id" value={c.id} />
                    <select
                      name="profile_id"
                      aria-label={`Account for ${c.name}`}
                      defaultValue={c.profile_id ?? ''}
                      className="fg-input text-small"
                      style={{ padding: '6px 10px', minWidth: 160 }}
                    >
                      <option value="">— not linked —</option>
                      {linkableProfiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.full_name}
                        </option>
                      ))}
                    </select>
                    <SubmitButton variant="ghost" size="sm">
                      Link
                    </SubmitButton>
                  </form>

                  <form action={toggleCleanerActive}>
                    <input type="hidden" name="cleaner_id" value={c.id} />
                    <input
                      type="hidden"
                      name="is_active"
                      value={c.is_active ? 'false' : 'true'}
                    />
                    <SubmitButton variant="ghost" size="sm">
                      {c.is_active ? 'Deactivate' : 'Activate'}
                    </SubmitButton>
                  </form>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
