import type { SettingLine } from '@/lib/gatherings/logic'

export function SettingList({ lines }: { lines: SettingLine[] }) {
  if (lines.length === 0) return null
  return (
    <ul className="text-sm">
      {lines.map((l) => (
        <li key={l.id}>
          <strong>{l.needed}</strong> × {l.name}
          {l.location && <span style={{ color: 'var(--color-muted)' }}> ({l.location})</span>}
          {l.short > 0 && <strong style={{ color: 'var(--color-red)' }}> {l.short} short, we own {l.owned}</strong>}
        </li>
      ))}
    </ul>
  )
}
