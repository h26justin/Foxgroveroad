import { describe, expect, it } from 'vitest'
import {
  chooseBedForMove,
  conflictingBedIds,
  friendlyError,
  isDuplicateError,
  nextPosition,
  parseGuestCounts,
  parseGuestSlots,
  validateStayDates,
} from './logic'

describe('friendlyError', () => {
  it('maps known Postgres errors to plain English', () => {
    expect(friendlyError('Bed 3a8 already has an approved booking overlapping these dates')).toBe(
      'That bed already has another booking on those dates.',
    )
    expect(friendlyError('insert violates foreign key constraint "x"')).toBe(
      'That booking or bed no longer exists.',
    )
    expect(friendlyError('duplicate key value violates unique constraint')).toBe(
      'That guest is already in this booking.',
    )
  })

  it('passes other messages through and handles empty input', () => {
    expect(friendlyError('Boom')).toBe('Boom')
    expect(friendlyError(null)).toBe('Something went wrong.')
    expect(friendlyError(undefined)).toBe('Something went wrong.')
  })
})

describe('isDuplicateError', () => {
  it('detects unique violations case-insensitively', () => {
    expect(isDuplicateError('DUPLICATE key')).toBe(true)
    expect(isDuplicateError('other')).toBe(false)
    expect(isDuplicateError(null)).toBe(false)
  })
})

describe('parseGuestCounts', () => {
  it('accepts valid counts', () => {
    expect(parseGuestCounts('2', '0')).toEqual({ adults: 2, children: 0 })
    expect(parseGuestCounts('20', '20')).toEqual({ adults: 20, children: 20 })
  })

  it.each([
    ['0', '0', 'Adults must be between 1 and 20'],
    ['21', '0', 'Adults must be between 1 and 20'],
    ['', '0', 'Adults must be between 1 and 20'],
    ['abc', '0', 'Adults must be between 1 and 20'],
    ['2', '-1', 'Children must be between 0 and 20'],
    ['2', '21', 'Children must be between 0 and 20'],
    ['2', '', 'Children must be between 0 and 20'],
  ])('rejects adults=%j children=%j', (a, c, error) => {
    expect(parseGuestCounts(a, c)).toEqual({ error })
  })
})

describe('validateStayDates', () => {
  it('requires both dates and a positive stay', () => {
    expect(validateStayDates('', '2026-05-02')).toBe('Missing dates')
    expect(validateStayDates('2026-05-02', '')).toBe('Missing dates')
    expect(validateStayDates('2026-05-02', '2026-05-02')).toBe('Check-out must be after check-in')
    expect(validateStayDates('2026-05-03', '2026-05-02')).toBe('Check-out must be after check-in')
    expect(validateStayDates('2026-12-31', '2027-01-01')).toBeNull()
  })
})

describe('parseGuestSlots', () => {
  it('parses existing and new guests in order', () => {
    const json = JSON.stringify([
      { guest_id: 'g1', room_id: 'r1' },
      { full_name: '  New Person  ', link_profile_id: 'p1' },
      { full_name: 'Kid', room_id: '' },
    ])
    expect(parseGuestSlots(json)).toEqual({
      slots: [
        { kind: 'existing', guestId: 'g1', roomId: 'r1' },
        { kind: 'new', name: 'New Person', linkProfileId: 'p1', roomId: null },
        { kind: 'new', name: 'Kid', linkProfileId: null, roomId: null },
      ],
    })
  })

  it('prefers guest_id when both are present', () => {
    const r = parseGuestSlots(JSON.stringify([{ guest_id: 'g1', full_name: 'Ignored' }]))
    expect(r).toEqual({ slots: [{ kind: 'existing', guestId: 'g1', roomId: null }] })
  })

  it.each([
    ['not json', 'Invalid guests payload'],
    ['{"a":1}', 'Invalid guests payload'],
    ['[]', 'Add at least one guest staying'],
    [JSON.stringify(Array.from({ length: 31 }, (_, i) => ({ guest_id: `g${i}` }))), 'That is a lot of guests — maximum 30'],
    ['[{}]', 'Empty guest entry — type a name or pick from the list'],
    ['[null]', 'Empty guest entry — type a name or pick from the list'],
    ['[{"full_name":"   "}]', 'Empty guest entry — type a name or pick from the list'],
  ])('rejects %s', (json, error) => {
    expect(parseGuestSlots(json)).toEqual({ error })
  })

  it('rejects over-long names', () => {
    const name = 'x'.repeat(201)
    expect(parseGuestSlots(JSON.stringify([{ full_name: name }]))).toEqual({
      error: `Name "${'x'.repeat(30)}…" is too long`,
    })
    expect('slots' in parseGuestSlots(JSON.stringify([{ full_name: 'x'.repeat(200) }]))).toBe(true)
  })

  it('accepts exactly 30 guests', () => {
    const json = JSON.stringify(Array.from({ length: 30 }, (_, i) => ({ guest_id: `g${i}` })))
    const r = parseGuestSlots(json)
    expect('slots' in r && r.slots.length).toBe(30)
  })
})

describe('conflictingBedIds', () => {
  it('ignores bookings from the same request and rows without a bed', () => {
    const out = conflictingBedIds(
      [
        { bed_id: 'b1', request_id: 'req-A' },
        { bed_id: 'b2', request_id: 'req-B' },
        { bed_id: 'b3', request_id: null },
        { bed_id: null, request_id: 'req-B' },
      ],
      'req-A',
    )
    expect([...out].sort()).toEqual(['b2', 'b3'])
  })

  it('treats everything as a conflict when the moving booking has no request', () => {
    const out = conflictingBedIds([{ bed_id: 'b1', request_id: 'req-A' }], null)
    expect([...out]).toEqual(['b1'])
  })
})

describe('chooseBedForMove', () => {
  const candidates = [
    { id: 'single-1', bed_type: 'single' },
    { id: 'double-1', bed_type: 'double' },
    { id: 'double-2', bed_type: 'double' },
  ]
  const base = {
    candidates,
    currentRoomId: 'room-1',
    currentBedId: 'double-1',
    currentBedType: 'double',
    targetRoomId: 'room-1',
  }

  it('keeps the current bed when staying in the same room and it is free', () => {
    expect(chooseBedForMove({ ...base, blocked: new Set() })).toBe('double-1')
  })

  it('falls back to a free bed of the same type', () => {
    expect(chooseBedForMove({ ...base, blocked: new Set(['double-1']) })).toBe('double-2')
    expect(
      chooseBedForMove({ ...base, targetRoomId: 'room-2', blocked: new Set() }),
    ).toBe('double-1')
  })

  it('then any free bed, then null', () => {
    expect(chooseBedForMove({ ...base, blocked: new Set(['double-1', 'double-2']) })).toBe('single-1')
    expect(
      chooseBedForMove({ ...base, blocked: new Set(['double-1', 'double-2', 'single-1']) }),
    ).toBeNull()
  })
})

describe('nextPosition', () => {
  it('starts at 0 and follows the highest existing position', () => {
    expect(nextPosition(null)).toBe(0)
    expect(nextPosition([])).toBe(0)
    expect(nextPosition([{ position: 4 }])).toBe(5)
  })
})
