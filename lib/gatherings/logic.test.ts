import { describe, expect, it } from 'vitest'
import type { GatheringGuest, GatheringItem, Recipe } from '../types/gatherings'
import { atHouse, cookingTimeline, fmtTime, guestPlan, isAround, leaveHouse, mealCount, parseTimeline, tableSetting } from './logic'

const guest = (o: Partial<GatheringGuest>): GatheringGuest => ({
  id: 'g', gathering_id: 'x', guest_id: null, booking_request_id: null, name: 'G', is_child: false, rsvp: 'yes',
  staying: 'house', offsite_place: null, diet: null, arrives_on: '2026-12-22', arrives_time: null, arrives_by_flight: false,
  arrives_detail: null, leaves_on: '2026-12-27', leaves_time: null, leaves_by_flight: false, leaves_detail: null,
  needs_taxi: false, notes: null, invite_token: null, ...o,
})
const item = (o: Partial<GatheringItem>): GatheringItem => ({
  id: 'i', gathering_id: 'x', day: '2026-12-24', at_time: '19:30:00', kind: 'meal', title: 'Dinner', details: null,
  guest_visible: true, attendee_ids: null, hosts_eating: 2, covers: null, lay_by: null, table_notes: null, ...o,
})

describe('travel', () => {
  it('works out door times from flights', () => {
    expect(atHouse(guest({ arrives_time: '08:01:00', arrives_by_flight: true }))).toEqual({ day: '2026-12-22', time: '10:16' })
    expect(leaveHouse(guest({ leaves_time: '15:50', leaves_by_flight: true }))).toEqual({ day: '2026-12-27', time: '12:20' })
    expect(leaveHouse(guest({ leaves_time: '01:00', leaves_by_flight: true }))).toEqual({ day: '2026-12-26', time: '21:30' })
  })
  it('knows who is around', () => {
    const g = guest({ arrives_time: '18:30', leaves_time: '14:00' })
    expect(isAround(g, '2026-12-22', '10:00')).toBe(false)
    expect(isAround(g, '2026-12-22', '20:00')).toBe(true)
    expect(isAround(g, '2026-12-27', '19:30')).toBe(false)
    expect(isAround(guest({ rsvp: 'no' }), '2026-12-24')).toBe(false)
    expect(isAround(guest({ staying: 'day', arrives_on: '2026-12-25', leaves_on: null }), '2026-12-26')).toBe(false)
  })
  it('formats times', () => {
    expect([fmtTime('00:00'), fmtTime('12:30:00'), fmtTime('19:05')]).toEqual(['12am', '12:30pm', '7:05pm'])
  })
})

describe('meals', () => {
  const guests = [guest({ id: 'a', name: 'A', diet: 'Gluten free' }), guest({ id: 'b', name: 'B', rsvp: 'maybe' }), guest({ id: 'c', rsvp: 'no' })]
  it('counts hosts plus guests, flags unconfirmed, collects diets', () => {
    expect(mealCount(item({}), guests)).toEqual({ covers: 4, unconfirmed: 1, diets: [{ name: 'A', diet: 'Gluten free' }] })
    expect(mealCount(item({ attendee_ids: ['b'] }), guests).covers).toBe(3)
    expect(mealCount(item({ covers: 26 }), guests).covers).toBe(26)
  })
  it('spots tableware shortages', () => {
    const own = [{ id: 'p', name: 'Dinner plate', category: null, quantity: 28, location: null, notes: null }]
    expect(tableSetting(29, [{ item_id: 'i', tableware_id: 'p', per_person: 1, extra: 0 }], own)[0]).toMatchObject({ needed: 29, short: 1 })
    expect(tableSetting(9, [{ item_id: 'i', tableware_id: 'p', per_person: 0.25, extra: 1 }], own)[0]).toMatchObject({ needed: 4, short: 0 })
  })
  it('builds one cooking timeline back from serving time', () => {
    const r = (title: string, text: string) => ({ title, timeline: parseTimeline(text).steps }) as Recipe
    expect(cookingTimeline('2026-12-25', '16:00', [r('Potatoes', '60 | In the oven\n150 | Par-boil'), r('Turkey', '240 | On')]).map((s) => `${s.time} ${s.recipe}`)).toEqual([
      '12:00 Turkey', '13:30 Potatoes', '15:00 Potatoes',
    ])
    expect(parseTimeline('no number').bad).toEqual(['no number'])
  })
})

describe('guestPlan', () => {
  it('shows only visible items they are around for, and only their own travel', () => {
    const me = guest({ id: 'me', name: 'Me', arrives_time: '15:00' })
    const plan = guestPlan(
      [
        item({ title: 'Dinner', table_notes: 'SECRET' }),
        item({ id: '2', title: 'Hidden', guest_visible: false }),
        item({ id: '3', title: 'Someone else', attendee_ids: ['other'] }),
        item({ id: '4', title: 'After I leave', day: '2026-12-28' }),
      ],
      [me],
      { from: '2026-12-22', to: '2026-12-28' },
    )
    expect(plan.flatMap((d) => d.entries.map((e) => e.text))).toEqual(['Me arrives', 'Dinner'])
    expect(JSON.stringify(plan)).not.toContain('SECRET')
  })
})
