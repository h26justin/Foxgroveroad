import { describe, expect, it } from 'vitest'
import { addDaysISO, diffDaysISO, formatDateRange, nightsBetween } from './dates'

// vitest.config.ts pins TZ=Europe/London, so BST is in play here.

describe('addDaysISO', () => {
  it('is a no-op for 0 days during BST (the v45 off-by-one bug)', () => {
    // Local-midnight parsing + toISOString() used to return 2026-05-31.
    expect(addDaysISO('2026-06-01', 0)).toBe('2026-06-01')
    expect(addDaysISO('2026-07-15', 1)).toBe('2026-07-16')
  })

  it('crosses month and year ends', () => {
    expect(addDaysISO('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDaysISO('2026-02-28', 1)).toBe('2026-03-01')
    expect(addDaysISO('2028-02-28', 1)).toBe('2028-02-29') // leap year
    expect(addDaysISO('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysISO('2027-01-01', -1)).toBe('2026-12-31')
  })

  it('crosses both DST transitions', () => {
    // Clocks go forward 29 Mar 2026, back 25 Oct 2026.
    expect(addDaysISO('2026-03-28', 1)).toBe('2026-03-29')
    expect(addDaysISO('2026-03-29', 1)).toBe('2026-03-30')
    expect(addDaysISO('2026-10-24', 2)).toBe('2026-10-26')
    expect(addDaysISO('2026-10-26', -2)).toBe('2026-10-24')
  })

  it('handles large spans', () => {
    expect(addDaysISO('2026-01-01', 365)).toBe('2027-01-01')
  })
})

describe('diffDaysISO', () => {
  it('counts whole days across DST and month ends', () => {
    expect(diffDaysISO('2026-03-28', '2026-03-30')).toBe(2)
    expect(diffDaysISO('2026-10-24', '2026-10-26')).toBe(2)
    expect(diffDaysISO('2026-01-31', '2026-03-01')).toBe(29)
    expect(diffDaysISO('2026-12-31', '2026-12-30')).toBe(-1)
  })

  it('is the inverse of addDaysISO', () => {
    for (const n of [-40, -1, 0, 1, 7, 90]) {
      expect(diffDaysISO('2026-03-15', addDaysISO('2026-03-15', n))).toBe(n)
    }
  })
})

describe('nightsBetween', () => {
  it('rounds away the 23/25-hour DST days', () => {
    expect(nightsBetween('2026-03-28', '2026-03-30')).toBe(2)
    expect(nightsBetween('2026-10-24', '2026-10-26')).toBe(2)
    expect(nightsBetween('2026-05-01', '2026-05-01')).toBe(0)
  })
})

describe('formatDateRange', () => {
  it('pluralises nights', () => {
    expect(formatDateRange('2026-05-12', '2026-05-13')).toMatch(/· 1 night$/)
    expect(formatDateRange('2026-05-12', '2026-05-14')).toMatch(/· 2 nights$/)
  })

  it('includes the year only on the check-out when both are the same year', () => {
    const s = formatDateRange('2026-05-12', '2026-05-14')
    expect(s.split(' → ')[0]).not.toMatch(/2026/)
    expect(s.split(' → ')[1]).toMatch(/2026/)
  })

  it('includes both years when the stay spans New Year', () => {
    const s = formatDateRange('2026-12-30', '2027-01-02')
    expect(s).toMatch(/2026.*→.*2027/)
    expect(s).toMatch(/· 3 nights$/)
  })
})
