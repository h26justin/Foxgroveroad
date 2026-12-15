import type { HousekeepingRoom, SortMode } from './types'

/** Pure room-ordering rules for /housekeeping (unit-tested). */

/**
 * "Most to do" ranking: rooms with more due tasks first, ties by name.
 * Returns room id → position (lower = higher in the list).
 */
export function rankByMostDue(
  rooms: HousekeepingRoom[],
  dueCount: (roomId: string) => number,
): Map<string, number> {
  const ranked = [...rooms].sort(
    (a, b) => dueCount(b.id) - dueCount(a.id) || a.name.localeCompare(b.name),
  )
  return new Map(ranked.map((r, i) => [r.id, i]))
}

/** True when the frozen snapshot no longer matches the live ranking. */
export function isSnapshotStale(
  snapshot: Map<string, number>,
  live: Map<string, number>,
): boolean {
  for (const [id, pos] of live) {
    if (snapshot.get(id) !== pos) return true
  }
  return false
}

/**
 * Group rooms by floor and order each floor:
 *  - most_due: by the frozen snapshot (so rooms don't jump mid-clean)
 *  - custom:   by the saved order; unknown rooms go last, alphabetically
 * Floors are returned top floor first.
 */
export function groupRoomsByFloor(
  rooms: HousekeepingRoom[],
  sortMode: SortMode,
  snapshot: Map<string, number>,
  customOrder: string[],
): { roomsByFloor: Map<number, HousekeepingRoom[]>; orderedFloors: number[] } {
  const roomsByFloor = new Map<number, HousekeepingRoom[]>()
  for (const r of rooms) {
    const list = roomsByFloor.get(r.floor)
    if (list) list.push(r)
    else roomsByFloor.set(r.floor, [r])
  }

  const customPos = new Map(customOrder.map((id, i) => [id, i]))
  for (const list of roomsByFloor.values()) {
    if (sortMode === 'most_due') {
      list.sort((a, b) => {
        const pa = snapshot.get(a.id) ?? Number.MAX_SAFE_INTEGER
        const pb = snapshot.get(b.id) ?? Number.MAX_SAFE_INTEGER
        return pa - pb || a.name.localeCompare(b.name)
      })
    } else {
      list.sort((a, b) => {
        const pa = customPos.get(a.id)
        const pb = customPos.get(b.id)
        if (pa !== undefined && pb !== undefined) return pa - pb
        if (pa !== undefined) return -1
        if (pb !== undefined) return 1
        return a.name.localeCompare(b.name)
      })
    }
  }

  const orderedFloors = Array.from(roomsByFloor.keys()).sort((a, b) => b - a)
  return { roomsByFloor, orderedFloors }
}

/** Flatten floor groups into one id list (top floor first). */
export function flattenOrder(
  roomsByFloor: Map<number, HousekeepingRoom[]>,
  orderedFloors: number[],
): string[] {
  return orderedFloors.flatMap((f) => (roomsByFloor.get(f) ?? []).map((r) => r.id))
}

/**
 * Move `movingId` to sit immediately before `beforeId`. Returns null when
 * `beforeId` isn't in the list (nothing to do).
 */
export function moveBefore(order: string[], movingId: string, beforeId: string): string[] | null {
  const without = order.filter((id) => id !== movingId)
  const idx = without.indexOf(beforeId)
  if (idx === -1) return null
  return [...without.slice(0, idx), movingId, ...without.slice(idx)]
}
