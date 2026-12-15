import { describe, expect, it } from 'vitest'
import { addMonths, computeNextDue, daysBetween, frequencyLabel } from '@/app/(app)/maintenance/schedule'

describe('addMonths', () => {
  it('adds months and rolls the year', () => {
    expect(addMonths('2026-05-12', 1)).toBe('2026-06-12')
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28')
    expect(addMonths('2026-05-12', 12)).toBe('2027-05-12')
    expect(addMonths('2026-05-12', 60)).toBe('2031-05-12')
    expect(addMonths('2026-03-15', -3)).toBe('2025-12-15')
  })

  it('clamps to the last day of shorter months', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29')
    expect(addMonths('2026-03-31', 1)).toBe('2026-04-30')
    expect(addMonths('2028-02-29', 12)).toBe('2029-02-28')
  })

  it('is unaffected by DST', () => {
    expect(addMonths('2026-02-28', 1)).toBe('2026-03-28')
    expect(addMonths('2026-09-30', 1)).toBe('2026-10-30')
  })
})

describe('computeNextDue', () => {
  it('uses last done + frequency when both exist', () => {
    expect(computeNextDue('2026-01-31', 1, '2020-01-01')).toBe('2026-02-28')
  })

  it('falls back to the stored date otherwise', () => {
    expect(computeNextDue(null, 12, '2027-01-01')).toBe('2027-01-01')
    expect(computeNextDue('2026-01-01', null, '2027-01-01')).toBe('2027-01-01')
    expect(computeNextDue('2026-01-01', 0, null)).toBeNull()
  })
})

describe('daysBetween', () => {
  it('counts calendar days, including across DST', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2)
    expect(daysBetween('2026-12-20', '2026-12-15')).toBe(-5)
  })
})

describe('frequencyLabel', () => {
  it.each([
    [null, 'One-off'],
    [0, 'One-off'],
    [1, 'Monthly'],
    [12, 'Yearly'],
    [24, 'Every 2 years'],
    [60, 'Every 5 years'],
    [6, 'Every 6 months'],
    [18, 'Every 18 months'],
  ])('%j → %s', (months, label) => {
    expect(frequencyLabel(months)).toBe(label)
  })
})
