import { Database } from 'lucide-react'
import { Icon } from '@/components/ui'

/**
 * Admin-only hint shown when a feature depends on a db/NN_*.sql
 * migration (11 by default) and it hasn't been applied yet. Renders nothing for others.
 */
export default function SchemaHint({
  show,
  feature,
  file = 'db/11_improvements.sql',
}: {
  show: boolean
  feature?: string
  file?: string
}) {
  if (!show) return null
  return (
    <div
      role="note"
      className="fg-card p-3 mb-4 text-sm flex items-center gap-2"
      style={{ background: 'var(--color-warn-soft)', color: 'var(--color-ink)' }}
    >
      <Icon icon={Database} size={16} />
      <span>
        {feature ? `${feature}: ` : ''}Run <code className="fg-mono">{file}</code> to enable.
      </span>
    </div>
  )
}
