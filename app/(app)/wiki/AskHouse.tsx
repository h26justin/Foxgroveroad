'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { Button } from '@/components/ui'
import { askHouse, type AskHouseResult } from './ask-actions'

/** "Ask the house" — AI Q&A over the wiki, house settings and contacts. */
export function AskHouse() {
  const [question, setQuestion] = useState('')
  const [result, setResult] = useState<AskHouseResult | null>(null)
  const [pending, startTransition] = useTransition()

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const q = question.trim()
    if (!q || pending) return
    startTransition(async () => {
      try {
        setResult(await askHouse(q))
      } catch {
        setResult({ ok: false, error: 'Something went wrong — try again.' })
      }
    })
  }

  return (
    <section className="fg-card p-4 mb-6" aria-labelledby="ask-house-heading">
      <h2
        id="ask-house-heading"
        className="text-lg mb-2"
        style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-ink)' }}
      >
        Ask the house
      </h2>
      <form onSubmit={submit} className="flex gap-2 flex-wrap">
        <label htmlFor="ask-house-q" className="fg-sr-only">
          Question
        </label>
        <input
          id="ask-house-q"
          className="fg-input flex-1"
          style={{ minWidth: 200 }}
          placeholder="e.g. How do I reset the boiler?"
          value={question}
          maxLength={500}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <Button type="submit" variant="gold" size="sm" loading={pending} disabled={!question.trim()}>
          Ask
        </Button>
      </form>

      <div aria-live="polite">
        {pending && (
          <p className="text-sm mt-3" style={{ color: 'var(--color-muted)' }}>
            Looking through the house info…
          </p>
        )}
        {!pending && result && !result.ok && (
          <p className="text-sm mt-3" style={{ color: 'var(--color-red)' }}>
            {result.error}
          </p>
        )}
        {!pending && result?.ok && (
          <div className="mt-3">
            <p className="text-sm" style={{ whiteSpace: 'pre-wrap', color: 'var(--color-ink)' }}>
              {result.answer}
            </p>
            {result.sources.length > 0 && (
              <p className="text-xs mt-2" style={{ color: 'var(--color-muted)' }}>
                From:{' '}
                {result.sources.map((s, i) => (
                  <span key={s.slug}>
                    {i > 0 && ', '}
                    <Link href={`/wiki/${s.slug}`} className="underline">
                      {s.title}
                    </Link>
                  </span>
                ))}
              </p>
            )}
            <p className="text-xs mt-2 fg-mono" style={{ color: 'var(--color-muted)' }}>
              AI answer — check the page before relying on it.
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
