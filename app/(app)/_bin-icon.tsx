import {
  Trash2,
  Recycle,
  Newspaper,
  LeafyGreen,
  Sprout,
  Battery,
  Shirt,
  Sofa,
  Wine,
  type LucideIcon,
} from 'lucide-react'

/**
 * Compact bin chip — colored circle background + line icon — used in
 * the dashboard collection list and the housekeeping reminder banner.
 *
 * Colours use palette tokens (so they adapt to dark mode) and loosely
 * follow UK council bin conventions:
 *   brown caddy  → food waste
 *   blue box     → paper & card
 *   green box    → mixed recycling
 *   black bin    → refuse / general waste
 *   green/brown  → garden
 *   red          → batteries
 *   purple       → textiles
 *   grey         → bulky
 *   amber        → glass
 */
type ServiceMatch = {
  Icon: LucideIcon
  /** background fill for the chip */
  bg: string
  /** stroke color for the icon */
  fg: string
}

function matchService(name: string): ServiceMatch {
  const s = name.toLowerCase()
  if (s.includes('food'))
    return { Icon: LeafyGreen, bg: 'var(--color-amber)', fg: 'var(--color-on-accent)' }
  if (s.includes('paper') || s.includes('cardboard') || s.includes('card'))
    return { Icon: Newspaper, bg: 'var(--color-blue)', fg: 'var(--color-on-accent)' }
  if (s.includes('garden'))
    return { Icon: Sprout, bg: 'var(--color-green)', fg: 'var(--color-on-accent)' }
  if (s.includes('battery') || s.includes('batteries') || s.includes('electrical'))
    return { Icon: Battery, bg: 'var(--color-red)', fg: 'var(--color-on-accent)' }
  if (s.includes('textile'))
    return { Icon: Shirt, bg: 'var(--color-slate)', fg: 'var(--color-on-slate)' }
  if (s.includes('bulky'))
    return { Icon: Sofa, bg: 'var(--color-muted)', fg: 'var(--color-on-accent)' }
  if (s.includes('glass') && !s.includes('mixed'))
    return { Icon: Wine, bg: 'var(--color-gold)', fg: 'var(--color-on-accent)' }
  if (s.includes('recycl'))
    return { Icon: Recycle, bg: 'var(--color-green)', fg: 'var(--color-on-accent)' }
  // Fallback: refuse / non-recyclable / general
  return { Icon: Trash2, bg: 'var(--color-ink)', fg: 'var(--color-cream)' }
}

export default function BinIcon({
  service,
  size = 24,
}: {
  service: string
  size?: number
}) {
  const { Icon, bg, fg } = matchService(service)
  const iconSize = Math.round(size * 0.62)
  return (
    <span
      aria-hidden
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        borderRadius: 999,
        background: bg,
        color: fg,
        flexShrink: 0,
      }}
    >
      <Icon size={iconSize} strokeWidth={2} />
    </span>
  )
}
