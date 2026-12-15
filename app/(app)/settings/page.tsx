import { headers } from 'next/headers'
import { requireProfile } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { getUserPrefs } from '@/lib/user-prefs'
import { updateProfile, updateAccessibilityMode, updateFeaturePrefs } from './actions'
import CalendarFeedSection from './CalendarFeedSection'
import InstallSection from './InstallSection'
import PushNotificationsSection from './PushNotificationsSection'
import { PageHeader, SubmitButton } from '@/components/ui'

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>
}) {
  const [profile, sp, supabase, hdrs] = await Promise.all([
    requireProfile(),
    searchParams,
    createClient(),
    headers(),
  ])
  const { saved, error } = sp
  const accMode = profile.accessibility_mode ?? 'normal'
  // v46: load per-user feature prefs so we can pre-check the toggles.
  const prefs = await getUserPrefs(profile.id)

  // Look up the user's calendar token + build the absolute feed URL.
  // We read calendar_token here rather than caching it on the profile
  // helper so it's never accidentally included in client-side payloads
  // from other pages.
  const { data: tokenRow } = await supabase
    .from('profiles')
    .select('calendar_token')
    .eq('id', profile.id)
    .maybeSingle()
  const calendarToken = (tokenRow as { calendar_token: string | null } | null)?.calendar_token ?? null
  const proto = hdrs.get('x-forwarded-proto') ?? 'https'
  const host = hdrs.get('host') ?? ''
  const feedUrl = calendarToken
    ? `${proto}://${host}/api/calendar/${calendarToken}`
    : null

  return (
    <div className="max-w-xl">
      <PageHeader title="Settings" description="Update your profile and display preferences." />

      {saved && (
        <div className="fg-msg-success mb-6" role="status">
          Saved.
        </div>
      )}
      {error && (
        <div className="fg-msg-error mb-6" role="alert">
          {error}
        </div>
      )}

      <form action={updateProfile} className="fg-card p-6 space-y-5 mb-6" aria-labelledby="settings-profile">
        <h2 id="settings-profile" className="fg-section-title" style={{ marginBottom: 0 }}>
          Profile
        </h2>
        <div>
          <label htmlFor="full_name" className="fg-label">
            Full name
          </label>
          <input
            id="full_name"
            name="full_name"
            type="text"
            required
            maxLength={80}
            defaultValue={profile.full_name}
            className="fg-input"
          />
        </div>

        <div>
          <label htmlFor="phone" className="fg-label">
            Phone <span className="fg-muted">(optional)</span>
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            placeholder="+44 ..."
            maxLength={30}
            defaultValue={profile.phone ?? ''}
            className="fg-input"
          />
        </div>

        <div>
          <span className="fg-label">Role</span>
          <div className="text-small py-2 px-3 rounded-[10px] fg-muted" style={{ background: 'var(--color-neutral-soft)' }}>
            <span className="capitalize fg-ink font-medium">{profile.role}</span>
            <span className="ml-2 text-meta">· changeable only by an admin</span>
          </div>
        </div>

        <div className="pt-2">
          <SubmitButton>Save profile</SubmitButton>
        </div>
      </form>

      <form action={updateAccessibilityMode} className="fg-card p-6 space-y-4" aria-labelledby="settings-display">
        <h2 id="settings-display" className="fg-section-title" style={{ marginBottom: 0 }}>
          Display
        </h2>
        <p className="text-small fg-muted">
          Make text larger across the app — useful for phones in hallways or if regular size is hard to read.
        </p>
        <div className="space-y-2" role="radiogroup" aria-labelledby="settings-display">
          <label className="fg-radio-row">
            <input type="radio" name="accessibility_mode" value="normal" defaultChecked={accMode === 'normal'} />
            <div>
              <div className="text-body font-medium fg-ink">Normal text</div>
              <div className="text-meta fg-muted">Default size</div>
            </div>
          </label>
          <label className="fg-radio-row">
            <input type="radio" name="accessibility_mode" value="large" defaultChecked={accMode === 'large'} />
            <div>
              <div className="text-lead font-medium fg-ink">Larger text</div>
              <div className="text-meta fg-muted">Bigger fonts and bigger checkboxes throughout</div>
            </div>
          </label>
        </div>
        <div className="pt-2">
          <SubmitButton>Save display</SubmitButton>
        </div>
      </form>

      {/* v46: feature toggles — hide tabs you don't care about. */}
      <form action={updateFeaturePrefs} className="fg-card p-6 space-y-3 mt-6" aria-labelledby="settings-features">
        <h2 id="settings-features" className="fg-section-title" style={{ marginBottom: 0 }}>
          Features
        </h2>
        <p className="text-small fg-muted">
          Show or hide optional tabs in the top nav. Doesn&rsquo;t affect what other people see.
        </p>
        <FeatureToggle
          name="show_expenses"
          label="Expenses"
          hint="House cost ledger (utilities, repairs, supplies)."
          defaultChecked={prefs.show_expenses}
        />
        <FeatureToggle
          name="show_contacts"
          label="Contacts"
          hint="Plumber, electrician, neighbour, GP."
          defaultChecked={prefs.show_contacts}
        />
        <FeatureToggle
          name="show_chat"
          label="Chat"
          hint="House message board — one general thread + per-booking threads."
          defaultChecked={prefs.show_chat}
        />
        <FeatureToggle
          name="show_wiki"
          label="House info wiki"
          hint="How-to guides (boiler, alarm, stopcock). Admin curates."
          defaultChecked={prefs.show_wiki}
        />
        <FeatureToggle
          name="email_notifications"
          label="Email me notifications"
          hint="Mirror push notifications to email — useful if you haven't installed the app on your phone. Opt-in."
          defaultChecked={prefs.email_notifications}
        />
        <div className="pt-2">
          <SubmitButton>Save preferences</SubmitButton>
        </div>
      </form>

      <div className="mt-6">
        <CalendarFeedSection feedUrl={feedUrl} />
      </div>

      <div className="mt-6">
        <InstallSection />
      </div>

      <div className="mt-6">
        <PushNotificationsSection />
      </div>
    </div>
  )
}

function FeatureToggle({
  name,
  label,
  hint,
  defaultChecked,
}: {
  name: string
  label: string
  hint: string
  defaultChecked: boolean
}) {
  return (
    <label className="fg-radio-row fg-radio-row--top">
      <input type="checkbox" name={name} value="1" defaultChecked={defaultChecked} />
      <div>
        <div className="text-body font-medium fg-ink">{label}</div>
        <div className="text-meta fg-muted">{hint}</div>
      </div>
    </label>
  )
}
