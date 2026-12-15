import type { LucideIcon, LucideProps } from 'lucide-react'

export type IconProps = Omit<LucideProps, 'ref'> & {
  /** A lucide-react icon component, e.g. `import { House } from 'lucide-react'`. */
  icon: LucideIcon
  /** Accessible name. When omitted the icon is decorative (aria-hidden). */
  label?: string
  /** Pixel size. Defaults to 20. */
  size?: number
}

/**
 * Thin wrapper around lucide-react so every icon in the app gets the
 * same stroke weight and correct a11y semantics.
 *
 *   <Icon icon={House} />                 // decorative
 *   <Icon icon={TriangleAlert} label="Open issue" />  // meaningful
 */
export function Icon({ icon: Glyph, label, size = 20, strokeWidth = 1.75, className, ...rest }: IconProps) {
  const a11y = label
    ? ({ role: 'img', 'aria-label': label } as const)
    : ({ 'aria-hidden': true, focusable: false } as const)
  return (
    <Glyph
      size={size}
      strokeWidth={strokeWidth}
      className={className ? `fg-icon ${className}` : 'fg-icon'}
      {...a11y}
      {...rest}
    />
  )
}

export type { LucideIcon }
