import Link from 'next/link'
import { GripVertical, RefreshCw, Sparkles } from 'lucide-react'
import { Icon } from '@/components/ui'
import PostOneshotButton from '../oneshots/PostOneshotButton'
import type { HousekeepingRoom, SortMode } from './types'

/** Date, title, admin/planner links and today's counts. */
export function HousekeepingHeader({
  isAdmin,
  showPlanLink,
  showOneshotButton,
  rooms,
  overdueCount,
  dueTodayCount,
  completedCount,
}: {
  isAdmin: boolean
  showPlanLink: boolean
  showOneshotButton: boolean
  rooms: HousekeepingRoom[]
  overdueCount: number
  dueTodayCount: number
  completedCount: number
}) {
  const dateStr = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
  const nothing = overdueCount + dueTodayCount === 0 && completedCount === 0
  return (
    <div className="mb-5">
      <p className="fg-section-label mb-1" style={{ color: 'var(--color-gold)' }}>
        {dateStr}
      </p>
      <div className="flex items-baseline justify-between flex-wrap gap-3">
        <h1 className="text-3xl md:text-4xl" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-ink)' }}>
          Housekeeping
        </h1>
        {(isAdmin || showPlanLink) && (
          <div className="flex items-center gap-2 flex-wrap">
            {showPlanLink && (
              <Link href="/housekeeping/plan" className="fg-btn-ghost text-xs inline-flex items-center gap-1" style={{ width: 'auto' }}>
                <Icon icon={Sparkles} size={14} /> Two-week plan
              </Link>
            )}
            {showOneshotButton && <PostOneshotButton rooms={rooms} />}
            {isAdmin && (
              <Link href="/admin/rooms" className="fg-btn-ghost text-xs" style={{ width: 'auto' }}>
                Manage tasks →
              </Link>
            )}
          </div>
        )}
      </div>
      <p className="text-sm fg-mono mt-2" style={{ color: 'var(--color-muted)' }}>
        {nothing ? (
          <span style={{ color: 'var(--color-green)' }}>Nothing due today.</span>
        ) : (
          [
            overdueCount > 0 && (
              <span key="o" style={{ color: 'var(--color-red)' }}>
                {overdueCount} overdue
              </span>
            ),
            dueTodayCount > 0 && <span key="d">{dueTodayCount} due today</span>,
            completedCount > 0 && (
              <span key="c" style={{ color: 'var(--color-green)' }}>
                {completedCount} done today
              </span>
            ),
          ]
            .filter(Boolean)
            .flatMap((el, i) => (i === 0 ? [el] : [' · ', el]))
        )}
      </p>
    </div>
  )
}

/** "Most to do" / "Custom" toggle, Re-sort and Reset. */
export function SortControls({
  sortMode,
  snapshotStale,
  hasCustomOrder,
  onMostDue,
  onCustom,
  onResort,
  onReset,
}: {
  sortMode: SortMode
  snapshotStale: boolean
  hasCustomOrder: boolean
  onMostDue: () => void
  onCustom: () => void
  onResort: () => void
  onReset: () => void
}) {
  return (
    <div className="flex items-center gap-2 mb-3 flex-wrap">
      <span className="fg-section-label" style={{ color: 'var(--color-muted)' }}>
        Sort:
      </span>
      <button
        type="button"
        onClick={onMostDue}
        className={`fg-chip${sortMode === 'most_due' ? ' fg-chip-active' : ''}`}
        aria-pressed={sortMode === 'most_due'}
      >
        Most to do
      </button>
      <button
        type="button"
        onClick={onCustom}
        className={`fg-chip inline-flex items-center gap-1${sortMode === 'custom' ? ' fg-chip-active' : ''}`}
        aria-pressed={sortMode === 'custom'}
      >
        <Icon icon={GripVertical} size={14} /> Custom
      </button>
      {sortMode === 'most_due' && snapshotStale && (
        <button
          type="button"
          onClick={onResort}
          className="fg-chip inline-flex items-center gap-1"
          style={{ color: 'var(--color-gold)', borderColor: 'var(--color-gold-border)' }}
          title="Re-rank rooms by current due counts"
        >
          <Icon icon={RefreshCw} size={14} /> Re-sort
        </button>
      )}
      {sortMode === 'custom' && hasCustomOrder && (
        <button
          type="button"
          onClick={onReset}
          className="fg-chip"
          style={{ color: 'var(--color-muted)' }}
          title="Reset custom order"
        >
          Reset
        </button>
      )}
      {sortMode === 'custom' && (
        <span className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
          Drag a room to reorder within its floor.
        </span>
      )}
    </div>
  )
}

/** Per-room filter chips (only rooms with something due). */
export function RoomChips({
  chips,
  activeRoomId,
  totalDueCount,
}: {
  chips: { id: string; name: string; count: number }[]
  activeRoomId: string | null
  totalDueCount: number
}) {
  if (chips.length === 0) return null
  return (
    <div className="fg-chip-strip mb-5">
      <Link href="/housekeeping" scroll={false} className={`fg-chip${!activeRoomId ? ' fg-chip-active' : ''}`}>
        All · {totalDueCount}
      </Link>
      {chips.map((r) => (
        <Link
          key={r.id}
          href={`/housekeeping?room=${r.id}`}
          scroll={false}
          className={`fg-chip${activeRoomId === r.id ? ' fg-chip-active' : ''}`}
        >
          {r.name} · {r.count}
        </Link>
      ))}
    </div>
  )
}
