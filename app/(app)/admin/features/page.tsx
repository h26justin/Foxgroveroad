import { requireAdmin } from '@/lib/auth'
import { FEATURES, getFeatureFlags } from '@/lib/feature-flags'
import { PageHeader, SubmitButton } from '@/components/ui'
import { setFeatureFlag } from './actions'

export default async function FeaturesAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>
}) {
  const [, sp, flags] = await Promise.all([
    requireAdmin(),
    searchParams,
    getFeatureFlags(),
  ])

  return (
    <div className="max-w-3xl">
      <PageHeader
        eyebrow="Admin"
        title="Features"
        description="Turn parts of the app on or off. Disabled features are hidden for everyone (including admins). Data is preserved — flipping a toggle back on restores access without any loss."
      />

      {sp.saved && <div className="fg-msg-success mb-6">Saved.</div>}
      {sp.error && <div className="fg-msg-error mb-6">{sp.error}</div>}

      <div className="space-y-3">
        {FEATURES.map((feat) => {
          const enabled = flags[feat.name] !== false
          return (
            <div key={feat.name} className="fg-card p-5">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h2 className="text-lead fg-ink">{feat.label}</h2>
                    {enabled ? (
                      <span className="fg-pill fg-pill-green">on</span>
                    ) : (
                      <span className="fg-pill fg-pill-muted">off</span>
                    )}
                  </div>
                  <p
                    className="text-small fg-muted"
                  >
                    {feat.description}
                  </p>
                </div>
                <form
                  action={setFeatureFlag}
                  className="flex items-center shrink-0"
                >
                  <input type="hidden" name="name" value={feat.name} />
                  <input
                    type="hidden"
                    name="enabled"
                    value={enabled ? 'false' : 'true'}
                  />
                  <SubmitButton variant={enabled ? 'ghost' : 'gold'} size="sm">
                    {enabled ? 'Turn off' : 'Turn on'}
                  </SubmitButton>
                </form>
              </div>
            </div>
          )
        })}
      </div>

      <p className="text-small mt-6 fg-muted">
        Note: turning a feature off hides its tab in the top navigation.
        If a user is currently on a disabled page they&rsquo;ll be sent to the
        Housekeeping page on their next click.
      </p>
    </div>
  )
}
