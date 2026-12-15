import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Icon } from './Icon'

export type PageHeaderProps = {
  /** Small gold uppercase line above the title (section / context). */
  eyebrow?: ReactNode
  title: ReactNode
  description?: ReactNode
  /** Buttons on the right (wraps under the title on phones). */
  actions?: ReactNode
  /** Optional back link rendered above the eyebrow. */
  back?: { href: string; label: string }
  className?: string
}

/**
 * Standard page heading: one h1 per page, serif display title.
 *
 *   <PageHeader eyebrow="Housekeeping" title="Today" description="3 rooms to turn over"
 *     actions={<Button href="/issues/new" variant="ghost">Report issue</Button>} />
 */
export function PageHeader({ eyebrow, title, description, actions, back, className }: PageHeaderProps) {
  return (
    <header className={className ? `fg-page-header ${className}` : 'fg-page-header'}>
      <div className="fg-page-header-text">
        {back && (
          <Link href={back.href} className="fg-page-header-back">
            <Icon icon={ChevronLeft} size={18} />
            {back.label}
          </Link>
        )}
        {eyebrow && <div className="fg-eyebrow">{eyebrow}</div>}
        <h1 className="fg-page-title">{title}</h1>
        {description && <div className="fg-page-description">{description}</div>}
      </div>
      {actions && <div className="fg-page-header-actions">{actions}</div>}
    </header>
  )
}
