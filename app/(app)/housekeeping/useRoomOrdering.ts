'use client'

import { useEffect, useState, useTransition, type PointerEvent } from 'react'
import { saveRoomOrder } from './actions'
import {
  flattenOrder,
  groupRoomsByFloor,
  isSnapshotStale,
  moveBefore,
  rankByMostDue,
} from './room-ordering'
import type { HousekeepingRoom, RoomOrderRow, SortMode } from './types'

type RoomDrag = { roomId: string; name: string; floor: number; x: number; y: number }

/**
 * Room ordering for /housekeeping: "Most to do" (a ranking snapshot frozen
 * while you tick, with a Re-sort affordance once stale) or "Custom"
 * (drag a room within its floor; persisted per user).
 */
export function useRoomOrdering({
  rooms,
  activeRoomId,
  hasActivity,
  dueCount,
  savedOrder,
}: {
  rooms: HousekeepingRoom[]
  /** Room chip filter from ?room= (shows just that room). */
  activeRoomId: string | null
  /** Whether a room has anything to show today ("Most to do" hides the rest). */
  hasActivity: (room: HousekeepingRoom) => boolean
  dueCount: (roomId: string) => number
  savedOrder: RoomOrderRow[]
}) {
  const [, startSave] = useTransition()
  const persist = (order: string[]) => startSave(async () => void (await saveRoomOrder(order)))

  const [sortMode, setSortMode] = useState<SortMode>(savedOrder.length > 0 ? 'custom' : 'most_due')
  const [customOrder, setCustomOrder] = useState<string[]>(() => savedOrder.map((r) => r.room_id))
  const liveRanking = rankByMostDue(rooms, dueCount)
  const [snapshot, setSnapshot] = useState(liveRanking)
  const snapshotStale = sortMode === 'most_due' && isSnapshotStale(snapshot, liveRanking)

  // Custom mode lists every room so any of them can be dragged.
  const shown = activeRoomId
    ? rooms.filter((r) => r.id === activeRoomId)
    : sortMode === 'most_due'
      ? rooms.filter(hasActivity)
      : rooms
  const { roomsByFloor, orderedFloors } = groupRoomsByFloor(shown, sortMode, snapshot, customOrder)

  const switchToMostDue = () => {
    setSnapshot(liveRanking)
    setSortMode('most_due')
  }
  const switchToCustom = () => {
    setSortMode('custom')
    if (customOrder.length === 0) {
      const seeded = flattenOrder(roomsByFloor, orderedFloors)
      setCustomOrder(seeded)
      persist(seeded)
    }
  }
  // A UI preference, not data — no confirm.
  const resetCustom = () => {
    setCustomOrder([])
    setSnapshot(liveRanking)
    setSortMode('most_due')
    persist([])
  }
  const resort = () => setSnapshot(liveRanking)

  // ─── Drag to reorder (custom mode, within a floor) ───
  const [drag, setDrag] = useState<RoomDrag | null>(null)
  const [dropBeforeId, setDropBeforeId] = useState<string | null>(null)

  const onDragStart = (e: PointerEvent, room: HousekeepingRoom) => {
    if (sortMode !== 'custom') return
    if (e.button !== 0 && e.pointerType === 'mouse') return
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    setDrag({ roomId: room.id, name: room.name, floor: room.floor, x: e.clientX, y: e.clientY })
  }

  const onDragMove = (e: PointerEvent) => {
    if (!drag) return
    e.preventDefault()
    setDrag((prev) => (prev ? { ...prev, x: e.clientX, y: e.clientY } : prev))
    const card = document
      .elementsFromPoint(e.clientX, e.clientY)
      .find((el): el is HTMLElement => el instanceof HTMLElement && !!el.dataset.roomCard)
    const id = card?.dataset.roomId
    setDropBeforeId(
      id && Number(card?.dataset.floor) === drag.floor && id !== drag.roomId ? id : null,
    )
  }

  const endDrag = (e: PointerEvent) => {
    try {
      ;(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId)
    } catch {
      /* already released */
    }
    setDrag(null)
    setDropBeforeId(null)
  }

  const onDragEnd = (e: PointerEvent) => {
    if (!drag) return
    const movingId = drag.roomId
    const beforeId = dropBeforeId
    endDrag(e)
    if (!beforeId) return
    // Base on the full current order so rooms missing from the saved
    // order are included.
    const next = moveBefore(flattenOrder(roomsByFloor, orderedFloors), movingId, beforeId)
    if (!next) return
    setCustomOrder(next)
    persist(next)
  }

  const onDragCancel = (e: PointerEvent) => {
    if (drag) endDrag(e)
  }

  // Lock body scroll while dragging.
  useEffect(() => {
    if (!drag) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [drag])

  return {
    sortMode,
    customOrder,
    snapshotStale,
    roomsByFloor,
    orderedFloors,
    switchToMostDue,
    switchToCustom,
    resetCustom,
    resort,
    drag,
    dropBeforeId,
    dragHandlers: { onDragStart, onDragMove, onDragEnd, onDragCancel },
  }
}
