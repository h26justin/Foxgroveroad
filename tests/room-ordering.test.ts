import { describe, expect, it } from 'vitest'
import {
  flattenOrder,
  groupRoomsByFloor,
  isSnapshotStale,
  moveBefore,
  rankByMostDue,
} from '@/app/(app)/housekeeping/room-ordering'
import type { HousekeepingRoom } from '@/app/(app)/housekeeping/types'

const room = (id: string, name: string, floor: number): HousekeepingRoom => ({
  id,
  name,
  floor,
  room_type: 'bedroom',
})

const ROOMS = [
  room('k', 'Kitchen', 0),
  room('l', 'Lounge', 0),
  room('b1', 'Blue room', 1),
  room('g1', 'Green room', 1),
  room('att', 'Attic', 2),
]
const DUE: Record<string, number> = { k: 3, l: 0, b1: 1, g1: 1, att: 5 }
const dueCount = (id: string) => DUE[id] ?? 0

describe('rankByMostDue', () => {
  it('ranks by due count, ties alphabetically', () => {
    const rank = rankByMostDue(ROOMS, dueCount)
    expect([...rank.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => id)).toEqual([
      'att',
      'k',
      'b1',
      'g1',
      'l',
    ])
  })
})

describe('isSnapshotStale', () => {
  it('is false for an identical ranking and true once anything moves', () => {
    const live = rankByMostDue(ROOMS, dueCount)
    expect(isSnapshotStale(new Map(live), live)).toBe(false)
    const changed = rankByMostDue(ROOMS, (id) => (id === 'l' ? 9 : dueCount(id)))
    expect(isSnapshotStale(live, changed)).toBe(true)
  })

  it('treats a new room as stale', () => {
    const live = rankByMostDue(ROOMS, dueCount)
    const snapshot = new Map(live)
    snapshot.delete('att')
    expect(isSnapshotStale(snapshot, live)).toBe(true)
  })
})

describe('groupRoomsByFloor', () => {
  it('groups top floor first and orders by snapshot in most_due mode', () => {
    const snapshot = rankByMostDue(ROOMS, dueCount)
    const { roomsByFloor, orderedFloors } = groupRoomsByFloor(ROOMS, 'most_due', snapshot, [])
    expect(orderedFloors).toEqual([2, 1, 0])
    expect(roomsByFloor.get(0)!.map((r) => r.id)).toEqual(['k', 'l'])
    expect(flattenOrder(roomsByFloor, orderedFloors)).toEqual(['att', 'b1', 'g1', 'k', 'l'])
  })

  it('uses the saved order in custom mode, unknown rooms last alphabetically', () => {
    const { roomsByFloor, orderedFloors } = groupRoomsByFloor(ROOMS, 'custom', new Map(), [
      'l',
      'g1',
    ])
    expect(roomsByFloor.get(0)!.map((r) => r.id)).toEqual(['l', 'k'])
    expect(roomsByFloor.get(1)!.map((r) => r.id)).toEqual(['g1', 'b1'])
    expect(flattenOrder(roomsByFloor, orderedFloors)).toEqual(['att', 'g1', 'b1', 'l', 'k'])
  })
})

describe('moveBefore', () => {
  it('moves an id to sit before another', () => {
    expect(moveBefore(['a', 'b', 'c', 'd'], 'd', 'b')).toEqual(['a', 'd', 'b', 'c'])
    expect(moveBefore(['a', 'b', 'c', 'd'], 'a', 'd')).toEqual(['b', 'c', 'a', 'd'])
  })

  it('returns null when the target is missing or is the moving id', () => {
    expect(moveBefore(['a', 'b'], 'a', 'zz')).toBeNull()
    expect(moveBefore(['a', 'b'], 'a', 'a')).toBeNull()
  })
})
