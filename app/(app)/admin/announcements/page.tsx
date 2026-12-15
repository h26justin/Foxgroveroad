import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { createAnnouncement, deactivateAnnouncement } from './actions'
import { Megaphone } from 'lucide-react'
import { EmptyState, PageHeader, SubmitButton } from '@/components/ui'

export const revalidate = 30

export default async function AnnouncementsAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>
}) {
  const [, sp, supabase] = await Promise.all([
    requireAdmin(),
    searchParams,
    createClient(),
  ])
  const { saved, error } = sp

  const { data: announcements } = await supabase
    .from('announcements')
    .select('id, body, is_active, dismissible, created_at')
    .order('created_at', { ascending: false })
    .limit(20)

  const rows = (announcements ?? []) as { id: string; body: string; is_active: boolean; created_at: string }[]
  const active = rows.find((r) => r.is_active)

  return (
    <div className="max-w-2xl">
      <PageHeader
        back={{ href: '/admin/team', label: 'Admin' }}
        title="Announcements"
        description={'Post a short note that appears as a banner at the top of every page for every user. One active banner at a time — posting a new one retires the previous one.'}
      />

      {saved && <div className="fg-msg-success mb-6">{saved}</div>}
      {error && <div className="fg-msg-error mb-6">{error}</div>}

      <form action={createAnnouncement} className="fg-card p-6 space-y-4 mb-8">
        <div>
          <label htmlFor="body" className="fg-label">
            Message
          </label>
          <textarea
            id="body"
            name="body"
            rows={3}
            maxLength={500}
            required
            placeholder="Boiler being serviced Tuesday afternoon — hot water may be off for an hour."
            className="fg-input"
          />
          <p className="fg-helptext">Max 500 characters.</p>
        </div>

        <label className="fg-radio-row">
          <input type="checkbox" name="dismissible" value="1" defaultChecked />
          <span className="text-small fg-ink">Users can dismiss it</span>
        </label>

        <div className="pt-2">
          <SubmitButton icon={<Megaphone size={18} aria-hidden />}>Post announcement</SubmitButton>
        </div>
      </form>

      {active && (
        <div className="mb-8">
          <h2 className="fg-section-title">Currently active</h2>
          <div className="fg-card p-4 fg-card-accent-amber">
            <div className="text-body mb-3 fg-ink">
              {active.body}
            </div>
            <form action={deactivateAnnouncement}>
              <input type="hidden" name="id" value={active.id} />
              <SubmitButton variant="ghost" size="sm">
                Retire
              </SubmitButton>
            </form>
          </div>
        </div>
      )}

      <div>
        <h2 className="fg-section-title">Recent</h2>
        <div className="space-y-2">
          {rows.filter((r) => !r.is_active).slice(0, 10).map((r) => (
            <div key={r.id} className="fg-card p-3 text-small">
              <div className="text-meta mb-1 fg-muted">
                {new Date(r.created_at).toLocaleString('en-GB', { timeZone: 'Europe/London' })}
              </div>
              <div className="fg-ink">{r.body}</div>
            </div>
          ))}
          {rows.filter((r) => !r.is_active).length === 0 && (
            <EmptyState compact appearance="plain" title="No retired announcements yet" headingLevel={3} />
          )}
        </div>
      </div>
    </div>
  )
}
