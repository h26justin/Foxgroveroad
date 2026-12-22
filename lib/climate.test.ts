import { describe, expect, it } from 'vitest'
import { dueCommands, londonNow, type ClimateRoom, type ClimateSettings, type LogRow, type Stay } from './climate'

const settings: ClimateSettings = {
  enabled: true, heat_start: '12:00:00', cool_start: '08:00:00',
  heat_months: [10, 11, 12, 1, 2, 3, 4], cool_months: [6, 7, 8, 9],
}
const room: ClimateRoom = {
  room_id: 'r1', enabled: true, heat_entity: 'climate.attic', heat_temp: 20, setback_temp: 16,
  cool_entity: 'climate.attic_ac', cool_temp: 21,
}
const winter: Stay = { room_id: 'r1', check_in: '2026-12-22', check_out: '2026-12-27' }
const summer: Stay = { room_id: 'r1', check_in: '2027-07-10', check_out: '2027-07-12' }
const run = (now: string, stays: Stay[], log: LogRow[] = [], over: Partial<ClimateSettings> = {}, r = room) =>
  dueCommands({ settings: { ...settings, ...over }, rooms: [r], stays, log, now, checkOutTime: '11:00' })
const logged = (stay: Stay, action: LogRow['action']): LogRow => ({
  command_id: `r1:${stay.check_in}:${action}`, room_id: 'r1', stay_key: `r1:${stay.check_in}`, action,
  entity_id: action.endsWith('cool') ? 'climate.attic_ac' : 'climate.attic',
})

describe('dueCommands', () => {
  it('heats from noon the day before, not earlier', () => {
    expect(run('2026-12-21T11:59', [winter])).toEqual([])
    expect(run('2026-12-21T12:00', [winter])).toMatchObject([{ id: 'r1:2026-12-22:heat', hvac_mode: 'heat', temperature: 20 }])
  })
  it('cools on the morning of arrival, not the day before', () => {
    expect(run('2027-07-09T20:00', [summer])).toEqual([])
    expect(run('2027-07-10T08:00', [summer])).toMatchObject([{ action: 'cool', entity_id: 'climate.attic_ac', temperature: 21 }])
  })
  it('sends each instruction once and leaves the guest in charge', () => {
    expect(run('2026-12-21T12:05', [winter], [logged(winter, 'heat')])).toEqual([])
    expect(run('2026-12-24T12:00', [winter])).toEqual([])
  })
  it('resets after check-out, once, and only what it turned on', () => {
    expect(run('2026-12-27T10:59', [winter], [logged(winter, 'heat')])).toEqual([])
    expect(run('2026-12-27T11:00', [winter], [logged(winter, 'heat')])).toMatchObject([{ action: 'reset_heat', hvac_mode: 'heat', temperature: 16 }])
    expect(run('2026-12-27T11:05', [winter], [logged(winter, 'heat'), logged(winter, 'reset_heat')])).toEqual([])
    expect(run('2026-12-27T11:00', [winter])).toEqual([])
    expect(run('2027-07-12T11:00', [summer], [logged(summer, 'cool')])).toMatchObject([{ action: 'reset_cool', hvac_mode: 'off', temperature: null }])
  })
  it('resets when a booking is cancelled after warm-up', () => {
    expect(run('2026-12-21T15:00', [], [logged(winter, 'heat')])).toMatchObject([{ action: 'reset_heat' }])
  })
  it('waits for the previous guest to leave, then hands straight over', () => {
    const next: Stay = { room_id: 'r1', check_in: '2026-12-27', check_out: '2026-12-29' }
    const log = [logged(winter, 'heat')]
    expect(run('2026-12-26T18:00', [winter, next], log)).toEqual([])
    expect(run('2026-12-27T11:00', [winter, next], log).map((c) => c.id)).toEqual(['r1:2026-12-27:heat'])
  })
  it('does nothing when the first guest is still there on the second guest’s arrival day', () => {
    const joins: Stay = { room_id: 'r1', check_in: '2026-12-24', check_out: '2026-12-27' }
    expect(run('2026-12-23T18:00', [winter, joins], [logged(winter, 'heat')])).toEqual([])
  })
  it('respects the master switch, room switch and missing entities', () => {
    expect(run('2026-12-21T13:00', [winter], [], { enabled: false })).toEqual([])
    expect(run('2026-12-21T13:00', [winter], [], {}, { ...room, enabled: false })).toEqual([])
    expect(run('2026-12-21T13:00', [winter], [], {}, { ...room, heat_entity: null })).toEqual([])
  })
})

it('londonNow follows British Summer Time', () => {
  expect(londonNow(new Date('2026-12-21T12:00:00Z'))).toBe('2026-12-21T12:00')
  expect(londonNow(new Date('2027-07-10T07:00:00Z'))).toBe('2027-07-10T08:00')
})
