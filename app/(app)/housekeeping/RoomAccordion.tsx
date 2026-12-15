'use client'

import type { PointerEvent } from 'react'
import {
  ArrowUpRight,
  Bath,
  BedDouble,
  ChevronRight,
  ConciergeBell,
  CookingPot,
  GripVertical,
  House,
  Sofa,
  TriangleAlert,
  UtensilsCrossed,
  WashingMachine,
  type LucideIcon,
} from 'lucide-react'
import { Icon } from '@/components/ui'
import type { PlantWithStatus } from '@/lib/plants'
import ReportIssueButton from '../issues/ReportIssueButton'
import PlantsSection from '../plants/PlantsSection'
import RoomStatusLight from '../RoomStatusLight'
import CompletedSection from './CompletedSection'
import PrearrivalSection from './PrearrivalSection'
import TaskRow from './TaskRow'
import type {
  Completion,
  DueTask,
  HousekeepingRoom,
  PrearrivalInfo,
  RoomStatusInfo,
  SortMode,
} from './types'

const ROOM_TYPE_ICON: Record<string, LucideIcon> = {
  bedroom: BedDouble,
  bathroom: Bath,
  kitchen: CookingPot,
  dining: UtensilsCrossed,
  living: Sofa,
  utility: WashingMachine,
  common: ArrowUpRight,
  global: House,
}

export type RoomDragHandlers = {
  onDragStart: (e: PointerEvent, room: HousekeepingRoom) => void
  onDragMove: (e: PointerEvent) => void
  onDragEnd: (e: PointerEvent) => void
  onDragCancel: (e: PointerEvent) => void
}

/** One room card: header with counts, expandable body with its tasks. */
export default function RoomAccordion({
  room,
  dueTasks,
  completions,
  openIssueCount,
  prearrival,
  statusInfo,
  plants,
  isExpanded,
  onToggle,
  canTick,
  currentUserId,
  isAdmin,
  sortMode,
  isDragging,
  isHoverTarget,
  onTick,
  onUndoCompletion,
  onFlagged,
  dragHandlers,
}: {
  room: HousekeepingRoom
  dueTasks: DueTask[]
  completions: Completion[]
  openIssueCount: number
  prearrival: PrearrivalInfo | null
  statusInfo: RoomStatusInfo | undefined
  plants: PlantWithStatus[]
  isExpanded: boolean
  onToggle: () => void
  canTick: boolean
  currentUserId: string
  isAdmin: boolean
  sortMode: SortMode
  isDragging: boolean
  isHoverTarget: boolean
  onTick: (task: DueTask) => void
  onUndoCompletion: (completion: Completion) => void
  onFlagged: (msg: string) => void
  dragHandlers: RoomDragHandlers
}) {
  const prepLeft = prearrival ? prearrival.templates.length - prearrival.checkedTemplateIds.length : 0

  return (
    <div
      data-room-card="1"
      data-room-id={room.id}
      data-floor={room.floor}
      className={['fg-room-card', isDragging ? 'is-dragging' : '', isHoverTarget ? 'is-drop-target' : '']
        .filter(Boolean)
        .join(' ')}
    >
      <div className="fg-room-header-wrap">
        {sortMode === 'custom' && (
          <div
            className="fg-room-handle"
            onPointerDown={(e) => dragHandlers.onDragStart(e, room)}
            onPointerMove={dragHandlers.onDragMove}
            onPointerUp={dragHandlers.onDragEnd}
            onPointerCancel={dragHandlers.onDragCancel}
            title="Drag to reorder"
            aria-label={`Drag ${room.name}`}
          >
            <Icon icon={GripVertical} size={16} />
          </div>
        )}
        <button type="button" onClick={onToggle} className="fg-room-header" aria-expanded={isExpanded}>
          <span className={`fg-room-chevron${isExpanded ? ' is-open' : ''}`} aria-hidden>
            <Icon icon={ChevronRight} size={12} />
          </span>
          <Icon icon={ROOM_TYPE_ICON[room.room_type] ?? House} size={20} style={{ marginRight: 4 }} />
          {statusInfo && (
            <span style={{ marginRight: 8, display: 'inline-flex' }}>
              <RoomStatusLight info={statusInfo} />
            </span>
          )}
          <span className="fg-room-name">{room.name}</span>
          <span className="fg-room-counts">
            {prepLeft > 0 && (
              <span className="fg-room-prearrival-pill inline-flex items-center gap-1">
                <Icon icon={ConciergeBell} size={12} /> {prepLeft} prep
              </span>
            )}
            {openIssueCount > 0 && (
              <span className="fg-room-issue-pill inline-flex items-center gap-1">
                <Icon icon={TriangleAlert} size={12} label="Open issues" /> {openIssueCount}
              </span>
            )}
            {dueTasks.length > 0 && (
              <span className="fg-room-badge fg-room-badge-due">{dueTasks.length} due</span>
            )}
            {completions.length > 0 && (
              <span className="fg-room-badge fg-room-badge-done">{completions.length} done</span>
            )}
          </span>
        </button>
      </div>

      {isExpanded && (
        <div className="fg-room-body">
          {prearrival && <PrearrivalSection roomId={room.id} prearrival={prearrival} canTick={canTick} />}

          {dueTasks.length > 0 && (
            <div className="space-y-2 px-3 py-3">
              {dueTasks.map((task) => (
                <TaskRow
                  key={task.id}
                  name={task.name}
                  notes={task.notes}
                  status={task.status}
                  daysOverdue={task.days_overdue}
                  frequencyDays={task.frequency_days}
                  taskKind={task.task_kind ?? 'recurring'}
                  canTick={canTick}
                  canFlag={isAdmin}
                  roomId={room.id}
                  roomName={room.name}
                  onTick={() => onTick(task)}
                  onFlagged={onFlagged}
                />
              ))}
            </div>
          )}

          {completions.length > 0 && (
            <CompletedSection
              completions={completions}
              canUndo={canTick}
              currentUserId={currentUserId}
              isAdmin={isAdmin}
              onUndo={onUndoCompletion}
            />
          )}

          {/* v34: plants checklist — only the global house room gets this */}
          {plants.length > 0 && (
            <div className="px-3 pb-2">
              <PlantsSection
                initialPlants={plants}
                canWater={canTick}
                currentUserId={currentUserId}
                isAdmin={isAdmin}
              />
            </div>
          )}

          {dueTasks.length === 0 && completions.length === 0 && plants.length === 0 && (
            <p className="text-xs fg-mono text-center py-6" style={{ color: 'var(--color-muted)' }}>
              No tasks needed in this room today.
            </p>
          )}

          <div className="px-3 pb-3 pt-1 flex justify-end" style={{ borderTop: '1px solid var(--color-warm)' }}>
            <ReportIssueButton roomId={room.id} roomName={room.name} />
          </div>
        </div>
      )}
    </div>
  )
}
