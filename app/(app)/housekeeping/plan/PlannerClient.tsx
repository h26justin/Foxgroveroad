'use client'

import { useState, useTransition } from 'react'
import { Button, Spinner } from '@/components/ui'
import { generateTurnoverPlan, type TurnoverPlan } from './actions'

function dayLabel(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })
}

export default function PlannerClient() {
  const [plan, setPlan] = useState<TurnoverPlan | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function run() {
    setError(null)
    startTransition(async () => {
      const res = await generateTurnoverPlan().catch(() => ({ ok: false as const, error: 'Something went wrong — try again.' }))
      if (res.ok) setPlan(res.plan)
      else setError(res.error)
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <Button type="button" variant="gold" onClick={run} loading={pending}>
          {plan ? 'Regenerate plan' : 'Generate plan'}
        </Button>
        <span className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
          AI suggestion — adjust to what you know.
        </span>
      </div>

      <div aria-live="polite">
        {pending && (
          <div className="fg-card p-4 flex items-center gap-3" style={{ color: 'var(--color-muted)' }}>
            <Spinner label="Planning" />
            <span className="text-sm">Working out the next two weeks… this can take a minute or two.</span>
          </div>
        )}
        {!pending && error && <div className="fg-msg-error">{error}</div>}
      </div>

      {plan && !pending && (
        <>
          {plan.summary && (
            <p className="text-sm" style={{ color: 'var(--color-ink)' }}>
              {plan.summary}
            </p>
          )}
          {plan.warnings.length > 0 && (
            <div className="fg-card p-4" style={{ borderLeft: '4px solid var(--color-amber)' }}>
              <h2 className="text-sm font-semibold mb-2" style={{ color: 'var(--color-amber)' }}>
                Heads up
              </h2>
              <ul className="text-sm list-disc pl-5 space-y-1">
                {plan.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}
          {plan.days.length === 0 && (
            <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
              Nothing to schedule in the next two weeks.
            </p>
          )}
          {plan.days.map((d) => {
            const total = d.tasks.reduce((a, t) => a + (t.est_minutes || 0), 0)
            return (
              <section key={d.date} className="fg-card p-4">
                <div className="flex items-baseline justify-between gap-3 mb-2">
                  <h2 className="text-base" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-ink)' }}>
                    {dayLabel(d.date)}
                  </h2>
                  <span className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
                    ~{Math.round((total / 60) * 10) / 10} h
                  </span>
                </div>
                <ul className="space-y-2">
                  {d.tasks.map((t, i) => (
                    <li key={i} className="text-sm">
                      <div className="flex justify-between gap-3">
                        <span style={{ color: 'var(--color-ink)' }}>
                          <strong>{t.room}</strong> — {t.task}
                        </span>
                        <span className="fg-mono text-xs shrink-0" style={{ color: 'var(--color-muted)' }}>
                          {t.est_minutes} min
                        </span>
                      </div>
                      <div className="text-xs" style={{ color: 'var(--color-muted)' }}>
                        {t.reason}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </>
      )}
    </div>
  )
}
