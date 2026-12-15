import { describe, expect, it } from 'vitest'
import {
  assignLanes,
  formatShortRange,
  isWeekend,
  rowMinHeight,
  visibleSpan,
} from '@/app/(app)/house/calendar/geometry'

describe('visibleSpan', () => {
  it('clips a stay to the visible window', () => {
    expect(visibleSpan('2026-05-01', '2026-05-03', '2026-05-06', 30)).toEqual({ start: 2, end: 5 })
    expect(visibleSpan('2026-05-01', '2026-04-28', '2026-05-03', 30)).toEqual({ start: 0, end: 2 })
    expect(visibleSpan('2026-05-01', '2026-05-29', '2026-06-10', 30)).toEqual({ start: 28, end: 30 })
  })

  it('returns null when the stay is outside the window', () => {
    expect(visibleSpan('2026-05-01', '2026-04-20', '2026-05-01', 30)).toBeNull()
    expect(visibleSpan('2026-05-01', '2026-05-31', '2026-06-02', 30)).toBeNull()
  })

  it('is exact across the BST changeover', () => {
    expect(visibleSpan('2026-03-27', '2026-03-29', '2026-03-31', 14)).toEqual({ start: 2, end: 4 })
  })
})

describe('assignLanes', () => {
  it('puts back-to-back stays in one lane', () => {
    const { laneById, laneCount } = assignLanes([
      { id: 'b', check_in: '2026-05-03', check_out: '2026-05-05' },
      { id: 'a', check_in: '2026-05-01', check_out: '2026-05-03' },
    ])
    expect(laneCount).toBe(1)
    expect(laneById.get('a')).toBe(0)
    expect(laneById.get('b')).toBe(0)
  })

  it('stacks overlapping stays and reuses freed lanes', () => {
    const { laneById, laneCount } = assignLanes([
      { id: 'a', check_in: '2026-05-01', check_out: '2026-05-05' },
      { id: 'b', check_in: '2026-05-02', check_out: '2026-05-04' },
      { id: 'c', check_in: '2026-05-03', check_out: '2026-05-06' },
      { id: 'd', check_in: '2026-05-04', check_out: '2026-05-07' },
    ])
    expect(laneById.get('a')).toBe(0)
    expect(laneById.get('b')).toBe(1)
    expect(laneById.get('c')).toBe(2)
    expect(laneById.get('d')).toBe(1) // b ended on the 4th
    expect(laneCount).toBe(3)
  })

  it('reports at least one lane when empty', () => {
    expect(assignLanes([]).laneCount).toBe(1)
  })
})

describe('rowMinHeight', () => {
  it('is 56px for a single lane and grows per stacked lane', () => {
    expect(rowMinHeight(0)).toBe(56)
    expect(rowMinHeight(1)).toBe(56)
    expect(rowMinHeight(2)).toBe(4 + 2 * 22 + 2 + 4)
    expect(rowMinHeight(3)).toBe(4 + 3 * 22 + 2 * 2 + 4)
  })
})

describe('formatShortRange / isWeekend', () => {
  it('formats a compact range', () => {
    expect(formatShortRange('2026-05-12', '2026-05-14')).toBe('12 May → 14 May')
  })

  it('detects Saturdays and Sundays', () => {
    expect(isWeekend('2026-12-19')).toBe(true) // Sat
    expect(isWeekend('2026-12-20')).toBe(true) // Sun
    expect(isWeekend('2026-12-21')).toBe(false) // Mon
  })
})
