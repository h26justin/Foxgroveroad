import { describe, expect, it } from 'vitest'
import { formatBinDate, nextCollections, parseIcsEvents, reminderForToday } from './bin-collections'

// Trimmed WasteWorks-style feed: CRLF endings, a folded SUMMARY, a
// parameterised DTSTART, an event with no DTSTART (skipped) and events
// out of order.
const FIXTURE = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20261216',
  'SUMMARY:Food waste collection',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20261209',
  'SUMMARY:Mixed Recycling (Cans, Plastics & Glass) colle',
  ' ction',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20261216',
  'SUMMARY:Paper & Cardboard collection',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'SUMMARY:Broken event',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART:20261223',
  'SUMMARY:Non-recyclable Refuse collection',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n')

describe('parseIcsEvents', () => {
  const events = parseIcsEvents(FIXTURE)

  it('unfolds, skips events without DTSTART and sorts by date', () => {
    expect(events).toEqual([
      { date: '2026-12-09', summary: 'Mixed Recycling (Cans, Plastics & Glass) collection' },
      { date: '2026-12-16', summary: 'Food waste collection' },
      { date: '2026-12-16', summary: 'Paper & Cardboard collection' },
      { date: '2026-12-23', summary: 'Non-recyclable Refuse collection' },
    ])
  })

  it('accepts LF-only input', () => {
    expect(parseIcsEvents(FIXTURE.replace(/\r\n/g, '\n'))).toEqual(events)
  })

  it('returns [] for garbage', () => {
    expect(parseIcsEvents('')).toEqual([])
    expect(parseIcsEvents('<html>not a calendar</html>')).toEqual([])
  })
})

describe('nextCollections', () => {
  const events = parseIcsEvents(FIXTURE)

  it('groups by date from today, strips "collection" and limits the count', () => {
    expect(nextCollections(events, 3, '2026-12-10')).toEqual([
      { date: '2026-12-16', services: ['Food waste', 'Paper & Cardboard'] },
      { date: '2026-12-23', services: ['Non-recyclable Refuse'] },
    ])
    expect(nextCollections(events, 1, '2026-12-01')).toHaveLength(1)
  })
})

describe('reminderForToday', () => {
  const events = parseIcsEvents(FIXTURE)

  it('says put bins out the evening before', () => {
    expect(reminderForToday(events, '2026-12-15')).toEqual({
      kind: 'put_out',
      collectionDate: '2026-12-16',
      services: ['Food waste', 'Paper & Cardboard'],
    })
  })

  it('says collection today on the day', () => {
    expect(reminderForToday(events, '2026-12-16')?.kind).toBe('today')
  })

  it('says bring bins in the day after', () => {
    expect(reminderForToday(events, '2026-12-17')).toMatchObject({
      kind: 'bring_in',
      collectionDate: '2026-12-16',
    })
  })

  it('prefers put_out over bring_in when collections are two days apart', () => {
    const e = [
      { date: '2026-03-28', summary: 'Food waste collection' },
      { date: '2026-03-30', summary: 'Paper collection' },
    ]
    // 29 Mar 2026 is the BST changeover.
    expect(reminderForToday(e, '2026-03-29')?.kind).toBe('put_out')
  })

  it('returns null on a quiet day', () => {
    expect(reminderForToday(events, '2026-12-12')).toBeNull()
  })
})

describe('formatBinDate', () => {
  it('formats as short weekday, day and month', () => {
    expect(formatBinDate('2026-12-16')).toBe('Wed 16 Dec')
  })
})
