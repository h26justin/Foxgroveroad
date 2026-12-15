export function Spinner({ label = 'Loading', className }: { label?: string; className?: string }) {
  return (
    <span role="status" className={className}>
      <span className="fg-spinner" aria-hidden="true" />
      <span className="fg-sr-only">{label}</span>
    </span>
  )
}
