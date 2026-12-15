import { X } from 'lucide-react'
import { Icon } from '@/components/ui'

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Pending', cls: 'fg-pill fg-pill-amber' },
  approved: { label: 'Approved', cls: 'fg-pill fg-pill-green' },
  declined: { label: 'Declined', cls: 'fg-pill fg-pill-muted' },
  cancelled: { label: 'Cancelled', cls: 'fg-pill fg-pill-muted' },
}

export function StatusPill({ status }: { status: string }) {
  const m = STATUS[status] ?? { label: status, cls: 'fg-pill fg-pill-muted' }
  return <span className={`${m.cls} text-xs shrink-0`}>{m.label}</span>
}

export default function PanelHeader({
  title,
  subtitle,
  status,
  onClose,
}: {
  title: string
  subtitle: string
  status: string | null
  onClose: () => void
}) {
  return (
    <div className="fg-panel-header">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <h2
            className="text-xl truncate"
            style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-ink)' }}
          >
            {title}
          </h2>
          {status && <StatusPill status={status} />}
        </div>
        <div className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
          {subtitle}
        </div>
      </div>
      <button type="button" onClick={onClose} className="fg-panel-close" aria-label="Close panel">
        <Icon icon={X} size={18} />
      </button>
    </div>
  )
}
