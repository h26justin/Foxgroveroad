'use client'

import { useMemo, useState } from 'react'
import { CircleCheck } from 'lucide-react'
import { Icon, useToast } from '@/components/ui'
import { floorLabel } from '@/lib/floors'
import type { PlantWithStatus } from '@/lib/plants'
import OneshotList, { type OneshotTask } from '../oneshots/OneshotList'
import {
  CompletionPhotoPrompt,
  CompletionPhotosProvider,
  type CompletionPhotoThumb,
} from './CompletionPhoto'
import { HousekeepingHeader, RoomChips, SortControls } from './HousekeepingHeader'
import RoomAccordion from './RoomAccordion'
import { useRoomOrdering } from './useRoomOrdering'
import { useTaskTicks } from './useTaskTicks'
import type {
  Completion,
  DueTask,
  HousekeepingRoom,
  PrearrivalInfo,
  RoomOrderRow,
  RoomStatusInfo,
} from './types'

function groupByRoom<T>(items: T[], roomOf: (t: T) => string | undefined): Map<string, T[]> {
  const m = new Map<string, T[]>()
  for (const it of items) {
    const id = roomOf(it)
    if (!id) continue
    const list = m.get(id)
    if (list) list.push(it)
    else m.set(id, [it])
  }
  return m
}

export default function HousekeepingClient({
  dueTasks: serverDueTasks,
  completions: serverCompletions,
  rooms,
  roomOrder,
  openIssuesCount,
  prearrivalByRoom,
  oneshotTasks,
  oneshotTasksEnabled,
  profile,
  activeRoomId,
  errorMessage,
  roomStatuses,
  plants,
  showPlanLink = false,
  completionPhotos = {},
  completionPhotosEnabled = false,
}: {
  dueTasks: DueTask[]
  completions: Completion[]
  rooms: HousekeepingRoom[]
  roomOrder: RoomOrderRow[]
  openIssuesCount: Record<string, number>
  prearrivalByRoom: Record<string, PrearrivalInfo>
  oneshotTasks: OneshotTask[]
  oneshotTasksEnabled: boolean
  profile: { id: string; full_name: string | null; role: string }
  activeRoomId: string | null
  errorMessage: string | null
  roomStatuses: Record<string, RoomStatusInfo>
  plants: PlantWithStatus[]
  /** AI turnover planner link (admin + cleaner, when AI assist is on). */
  showPlanLink?: boolean
  /** Turnover completion photos, keyed by task_completions.id. */
  completionPhotos?: Record<string, CompletionPhotoThumb[]>
  completionPhotosEnabled?: boolean
}) {
  const isAdmin = profile.role === 'admin'
  const canTick = isAdmin || profile.role === 'cleaner'
  const toast = useToast()
  const [photoPrompt, setPhotoPrompt] = useState<{ completionId: string; taskName: string } | null>(null)

  const { dueTasks, completions, tick, undoCompletion } = useTaskTicks({
    dueTasks: serverDueTasks,
    completions: serverCompletions,
    canTick,
    onTurnoverTicked: completionPhotosEnabled
      ? (completionId, task) => setPhotoPrompt({ completionId, taskName: task.name })
      : undefined,
  })

  const dueByRoom = useMemo(() => groupByRoom(dueTasks, (t) => t.room_id), [dueTasks])
  const completionsByRoom = useMemo(
    () => groupByRoom(completions, (c) => c.task_templates?.room_id),
    [completions],
  )

  // v34: keep the global house room visible when there are plants, so the
  // plants checklist is reachable on a quiet day.
  const ordering = useRoomOrdering({
    rooms,
    activeRoomId,
    hasActivity: (r) =>
      dueByRoom.has(r.id) || completionsByRoom.has(r.id) || (plants.length > 0 && r.room_type === 'global'),
    dueCount: (id) => dueByRoom.get(id)?.length ?? 0,
    savedOrder: roomOrder,
  })

  // Accordion: the chip-selected room opens automatically (adjusting
  // state during render when the prop changes, not in an effect).
  const [expandedRooms, setExpandedRooms] = useState<Set<string>>(
    () => new Set(activeRoomId ? [activeRoomId] : []),
  )
  const [seenActiveRoomId, setSeenActiveRoomId] = useState(activeRoomId)
  if (activeRoomId !== seenActiveRoomId) {
    setSeenActiveRoomId(activeRoomId)
    if (activeRoomId && !expandedRooms.has(activeRoomId)) {
      setExpandedRooms(new Set(expandedRooms).add(activeRoomId))
    }
  }
  const toggleRoom = (roomId: string) =>
    setExpandedRooms((prev) => {
      const next = new Set(prev)
      if (!next.delete(roomId)) next.add(roomId)
      return next
    })

  const overdueCount = dueTasks.filter((t) => t.status === 'overdue').length
  const dueTodayCount = dueTasks.filter((t) => t.status === 'due').length
  const chips = rooms
    .filter((r) => dueByRoom.has(r.id))
    .map((r) => ({ id: r.id, name: r.name, count: dueByRoom.get(r.id)?.length ?? 0 }))
    .sort((a, b) => b.count - a.count)

  return (
    <CompletionPhotosProvider
      value={{ enabled: completionPhotosEnabled, photos: completionPhotos, isAdmin, canUpload: canTick }}
    >
      <div>
        {photoPrompt && (
          <CompletionPhotoPrompt
            completionId={photoPrompt.completionId}
            taskName={photoPrompt.taskName}
            onDismiss={() => setPhotoPrompt(null)}
          />
        )}

        <HousekeepingHeader
          isAdmin={isAdmin}
          showPlanLink={showPlanLink}
          showOneshotButton={isAdmin && oneshotTasksEnabled}
          rooms={rooms}
          overdueCount={overdueCount}
          dueTodayCount={dueTodayCount}
          completedCount={completions.length}
        />

        <SortControls
          sortMode={ordering.sortMode}
          snapshotStale={ordering.snapshotStale}
          hasCustomOrder={ordering.customOrder.length > 0}
          onMostDue={ordering.switchToMostDue}
          onCustom={ordering.switchToCustom}
          onResort={ordering.resort}
          onReset={ordering.resetCustom}
        />

        <RoomChips chips={chips} activeRoomId={activeRoomId} totalDueCount={dueTasks.length} />

        {errorMessage && <div className="fg-msg-error mb-4">{errorMessage}</div>}

        {/* v23: admin-posted one-off tasks sit above the rota */}
        {oneshotTasksEnabled && (
          <OneshotList tasks={oneshotTasks} isAdmin={isAdmin} currentUserId={profile.id} />
        )}

        {dueTasks.length === 0 && completions.length === 0 && ordering.sortMode === 'most_due' && (
          <div className="fg-card p-8 text-center mt-6">
            <div className="flex justify-center mb-3" style={{ color: 'var(--color-green)' }}>
              <Icon icon={CircleCheck} size={36} />
            </div>
            <p className="text-base mb-2" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-ink)' }}>
              Nothing due today
            </p>
            <p className="text-sm fg-mono" style={{ color: 'var(--color-muted)' }}>
              Tasks will appear here when they need doing.
            </p>
          </div>
        )}

        {ordering.orderedFloors.map((floor) => (
          <section key={floor} className="fg-floor-group">
            <h2 className="fg-floor-heading">{floorLabel(floor)}</h2>
            <div className="space-y-3">
              {(ordering.roomsByFloor.get(floor) ?? []).map((room) => (
                <RoomAccordion
                  key={room.id}
                  room={room}
                  dueTasks={dueByRoom.get(room.id) ?? []}
                  completions={completionsByRoom.get(room.id) ?? []}
                  openIssueCount={openIssuesCount[room.id] ?? 0}
                  prearrival={prearrivalByRoom[room.id] ?? null}
                  statusInfo={roomStatuses[room.id]}
                  plants={room.room_type === 'global' ? plants : []}
                  isExpanded={expandedRooms.has(room.id)}
                  onToggle={() => toggleRoom(room.id)}
                  canTick={canTick}
                  currentUserId={profile.id}
                  isAdmin={isAdmin}
                  sortMode={ordering.sortMode}
                  isDragging={ordering.drag?.roomId === room.id}
                  isHoverTarget={ordering.dropBeforeId === room.id}
                  onTick={tick}
                  onUndoCompletion={undoCompletion}
                  onFlagged={(msg) => toast.success(msg)}
                  dragHandlers={ordering.dragHandlers}
                />
              ))}
            </div>
          </section>
        ))}

        {ordering.drag && (
          <div className="fg-room-ghost" style={{ left: ordering.drag.x, top: ordering.drag.y }} aria-hidden>
            {ordering.drag.name}
          </div>
        )}
      </div>
    </CompletionPhotosProvider>
  )
}
