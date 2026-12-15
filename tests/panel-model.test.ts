import { describe, expect, it } from 'vitest'
import {
  blockedBedOccupants,
  canonicalBedMap,
  checklistByRoom,
  cotSummary,
  groupBy,
  guestRoomsByFloor,
  hasAnyNotes,
  panelHeadline,
  pickableGuests,
} from '@/app/(app)/house/panel/panel-model'
import type { PanelBooking, PanelRequest, PanelRoom } from '@/app/(app)/house/panel/types'

const booking = (over: Partial<PanelBooking> = {}): PanelBooking => ({
  id: 'bk1',
  bed_id: 'bed-1',
  check_in: '2026-05-12',
  check_out: '2026-05-14',
  request_id: 'req1',
  guest_name: null,
  guest_id: null,
  status: 'approved',
  beds: { room_id: 'room-1' },
  profiles: null,
  ...over,
})

const request = (over: Partial<PanelRequest> = {}): PanelRequest => ({
  id: 'req1',
  check_in: '2026-05-12',
  check_out: '2026-05-15',
  adults: 2,
  children: 0,
  notes: null,
  status: 'approved',
  requested_by: 'u1',
  profiles: { full_name: 'Requester' },
  ...over,
})

const room = (over: Partial<PanelRoom>): PanelRoom => ({
  id: 'room-1',
  name: 'Blue',
  floor: 1,
  room_type: 'bedroom',
  is_owner_room: false,
  can_fit_cot: true,
  beds: [],
  ...over,
})

describe('panelHeadline', () => {
  it('names the tapped bed guest and uses the request span', () => {
    const h = panelHeadline(booking({ guest_name: 'Bed Guest' }), request())
    expect(h.guestName).toBe('Bed Guest')
    expect(h.nights).toBe(3)
    expect(h.dates).toMatch(/3 nights$/)
    expect(h.adultsLine).toBe('2 adults · sharing')
  })

  it('falls back through profile names', () => {
    expect(panelHeadline(booking({ profiles: { full_name: 'Prof' } }), null).guestName).toBe('Prof')
    expect(panelHeadline(booking(), request()).guestName).toBe('Requester')
    expect(panelHeadline(null, null)).toEqual({ guestName: 'Unknown', dates: '', nights: 0, adultsLine: null })
  })

  it('describes adult sleeping arrangements', () => {
    expect(panelHeadline(null, request({ adults: 1 })).adultsLine).toBe('1 adult')
    expect(panelHeadline(null, request({ adults: 3, adults_sharing: false })).adultsLine).toBe(
      '3 adults · separate beds',
    )
  })
})

describe('blockedBedOccupants', () => {
  it('keeps the first occupant per bed and skips bedless rows', () => {
    const m = blockedBedOccupants([
      booking({ bed_id: 'b1', guest_name: 'First' }),
      booking({ bed_id: 'b1', guest_name: 'Second' }),
      booking({ bed_id: 'b2', profiles: { full_name: 'Prof' } }),
      booking({ bed_id: 'b3' }),
      booking({ bed_id: '' }),
    ])
    expect(Object.fromEntries(m)).toEqual({ b1: 'First', b2: 'Prof', b3: 'Another guest' })
  })
})

describe('groupBy', () => {
  it('groups preserving order', () => {
    const m = groupBy([1, 2, 3, 4], (n) => n % 2)
    expect(m.get(1)).toEqual([1, 3])
    expect(m.get(0)).toEqual([2, 4])
  })
})

describe('cotSummary', () => {
  it('counts cots against cot-capable occupied rooms', () => {
    const children = [
      { id: 'c1', request_id: 'r', age_band: 'infant' as const, sleep_arrangement: 'cot' as const, position: 0 },
      { id: 'c2', request_id: 'r', age_band: 'infant' as const, sleep_arrangement: 'cot' as const, position: 1 },
      { id: 'c3', request_id: 'r', age_band: 'child' as const, sleep_arrangement: 'own_bed' as const, position: 2 },
    ]
    const rooms = [room({ id: 'a' }), room({ id: 'b', can_fit_cot: false }), room({ id: 'c' })]
    expect(cotSummary(children, rooms, new Set(['a', 'b']))).toEqual({
      cotsNeeded: 2,
      cotCapableOccupied: 1,
      cotShortfall: 1,
    })
    expect(cotSummary(children, rooms, new Set(['a', 'c'])).cotShortfall).toBe(0)
  })
})

describe('guestRoomsByFloor', () => {
  it('drops owner rooms and non-bedrooms; top floor first', () => {
    const { roomsByFloor, floorOrder } = guestRoomsByFloor([
      room({ id: 'g0', floor: 0 }),
      room({ id: 'g2', floor: 2 }),
      room({ id: 'owner', floor: 1, is_owner_room: true }),
      room({ id: 'kitchen', floor: 1, room_type: 'kitchen' }),
    ])
    expect(floorOrder).toEqual([2, 0])
    expect(roomsByFloor.has(1)).toBe(false)
  })
})

describe('canonicalBedMap', () => {
  it('maps canonical guests to their bed labels', () => {
    const rooms = [room({ id: 'room-1', name: 'Blue', beds: [{ id: 'bed-1', name: 'Left', bed_type: 'single', room_id: 'room-1' }] })]
    const m = canonicalBedMap(rooms, [
      booking({ guest_id: 'g1' }),
      booking({ id: 'bk2', guest_id: 'g2', bed_id: 'gone' }),
      booking({ id: 'bk3', guest_id: null }),
    ])
    expect(m.get('g1')).toEqual({ bed_id: 'bed-1', bed_label: 'Left', room_name: 'Blue', booking_id: 'bk1' })
    expect(m.get('g2')).toMatchObject({ bed_label: '?', room_name: '?' })
    expect(m.size).toBe(2)
  })
})

describe('checklistByRoom', () => {
  it('only includes occupied rooms and collects checked templates', () => {
    const { templatesByRoom, checkedTemplateIds } = checklistByRoom(
      [
        { id: 't1', room_id: 'a', name: 'Towels', position: 0 },
        { id: 't2', room_id: 'b', name: 'Cot', position: 0 },
      ],
      [{ id: 'c1', booking_request_id: 'r', template_id: 't1', room_id: 'a' }],
      new Set(['a']),
    )
    expect([...templatesByRoom.keys()]).toEqual(['a'])
    expect(checkedTemplateIds.has('t1')).toBe(true)
  })
})

describe('hasAnyNotes / pickableGuests', () => {
  it('detects any filled note field', () => {
    const empty = { dietary_notes: null, allergies: null, room_preference: null, things_they_bring: null, general_notes: null }
    expect(hasAnyNotes(empty)).toBe(false)
    expect(hasAnyNotes({ ...empty, allergies: 'Nuts' })).toBe(true)
    expect(hasAnyNotes({ ...empty, general_notes: '' })).toBe(false)
  })

  it('hides guests already on the booking', () => {
    const all = [{ id: 'g1' }, { id: 'g2' }]
    expect(pickableGuests(all, [{ guest_id: 'g1', full_name: 'A', linked_profile_id: null, position: 0 }])).toEqual([
      { id: 'g2' },
    ])
  })
})
