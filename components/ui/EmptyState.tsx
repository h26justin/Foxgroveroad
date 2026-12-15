import type { ReactNode } from 'react'
import { Icon, type LucideIcon } from './Icon'

export type EmptyStateProps = {
  /** A lucide icon component, or any node. */
  icon?: LucideIcon | ReactNode
  title: ReactNode
  body?: ReactNode
  /** Button(s) / link(s) for the next step. */
  action?: ReactNode
  tone?: 'default' | 'danger'
  /** 'card' = dashed card (default); 'plain' = no border/background. */
  appearance?: 'card' | 'plain'
  compact?: boolean
  /** Heading level for the title. Default 2. */
  headingLevel?: 1 | 2 | 3
  className?: string
}

function isLucide(x: unknown): x is LucideIcon {
  // lucide icons are forwardRef objects (or functions) with a render fn
  return typeof x === 'function' || (typeof x === 'object' && x !== null && 'render' in x)
}

/**
 *   <EmptyState icon={Sparkles} title="All done for today"
 *     body="Nothing left to clean. New tasks appear here automatically."
 *     action={<Button href="/house" variant="ghost">Back to house</Button>} />
 */
export function EmptyState({
  icon,
  title,
  body,
  action,
  tone = 'default',
  appearance = 'card',
  compact,
  headingLevel = 2,
  className,
}: EmptyStateProps) {
  const H = `h${headingLevel}` as 'h1' | 'h2' | 'h3'
  const cls = [
    'fg-empty',
    appearance === 'plain' && 'fg-empty--plain',
    compact && 'fg-empty--compact',
    tone === 'danger' && 'fg-empty--danger',
    className,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <div className={cls}>
      {icon !== undefined && (
        <div className="fg-empty-icon">
          {isLucide(icon) ? <Icon icon={icon} size={26} /> : (icon as ReactNode)}
        </div>
      )}
      <H className="fg-empty-title">{title}</H>
      {body && <div className="fg-empty-body">{body}</div>}
      {action && <div className="fg-empty-action">{action}</div>}
    </div>
  )
}
