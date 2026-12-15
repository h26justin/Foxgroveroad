/**
 * Shared skeleton shells used by route-level loading.tsx files.
 *
 * Why: Next 16 only prefetches dynamic routes when they ship a
 * loading.tsx boundary. The visual fidelity matters less than having
 * one — a header + card shell makes navigation feel instant.
 *
 * Styling is token-based (.fg-skeleton uses --color-warm, so it follows
 * dark mode) and the shimmer is switched off under
 * prefers-reduced-motion (see globals.css). The wrapper is announced
 * once to screen readers as "Loading…" and the blocks are hidden.
 */

import type { CSSProperties } from 'react'

function Bone({ style, className = '' }: { style?: CSSProperties; className?: string }) {
  return <div className={`fg-skeleton ${className}`.trim()} style={style} aria-hidden="true" />
}

function ShellFrame({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="fg-sr-only">Loading…</span>
      {children}
    </div>
  )
}

function HeaderBones({ titleWidth }: { titleWidth: number }) {
  return (
    <div className="mb-8">
      <Bone className="mb-2" style={{ width: 80, height: 12 }} />
      <Bone className="mb-3" style={{ width: titleWidth, maxWidth: '80%', height: 34, borderRadius: 10 }} />
      <Bone style={{ width: 240, maxWidth: '90%', height: 14 }} />
    </div>
  )
}

export function FormShell({ headerWidth = 160 }: { headerWidth?: number }) {
  return (
    <ShellFrame>
      <HeaderBones titleWidth={headerWidth} />
      <Bone style={{ height: 320, borderRadius: 16 }} />
    </ShellFrame>
  )
}

export function ListShell({ rows = 5, rowHeight = 72 }: { rows?: number; rowHeight?: number }) {
  return (
    <ShellFrame>
      <HeaderBones titleWidth={180} />
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <Bone key={i} style={{ height: rowHeight, borderRadius: 14, opacity: Math.max(0.45, 1 - i * 0.12) }} />
        ))}
      </div>
    </ShellFrame>
  )
}

/** Grid of cards (dashboards, house overview). */
export function CardGridShell({ cards = 4, cardHeight = 140 }: { cards?: number; cardHeight?: number }) {
  return (
    <ShellFrame>
      <HeaderBones titleWidth={200} />
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: cards }).map((_, i) => (
          <Bone key={i} style={{ height: cardHeight, borderRadius: 16 }} />
        ))}
      </div>
    </ShellFrame>
  )
}
