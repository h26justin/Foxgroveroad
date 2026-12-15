import { describe, expect, it } from 'vitest'
import { buildBookingsIcs, escapeText, foldLine, toIcsDate, toIcsDateTime } from './ics'

const octets = (s: string) => new TextEncoder().encode(s).length
const BS = String.fromCharCode(92) // a single backslash

describe('escapeText', () => {
  it('escapes backslash, newlines, commas and semicolons (RFC 5545 3.3.11)', () => {
    expect(escapeText('a\\b')).toBe('a\\\\b')
    expect(escapeText('one\ntwo\r\nthree\rfour')).toBe('one\\ntwo\\nthree\\nfour')
    expect(escapeText('cots, beds; towels')).toBe(`cots${BS}, beds${BS}; towels`)
  })

  it('escapes the backslash before adding new ones', () => {
    expect(escapeText('\\,')).toBe('\\\\\\,')
  })
})

describe('foldLine', () => {
  it('leaves short lines alone', () => {
    const line = 'SUMMARY:' + 'x'.repeat(67)
    expect(octets(line)).toBe(75)
    expect(foldLine(line)).toBe(line)
  })

  it('folds long ASCII lines at 75 octets with a leading-space continuation', () => {
    const line = 'DESCRIPTION:' + 'a'.repeat(200)
    const parts = foldLine(line).split('\r\n')
    expect(parts.length).toBeGreaterThan(1)
    expect(octets(parts[0])).toBe(75)
    for (const p of parts.slice(1)) {
      expect(p.startsWith(' ')).toBe(true)
      expect(octets(p)).toBeLessThanOrEqual(75)
    }
    // Unfolding restores the original.
    expect(foldLine(line).replace(/\r\n /g, '')).toBe(line)
  })

  it('never splits a multi-byte character', () => {
    const line = 'SUMMARY:' + '—é🏠'.repeat(40)
    const folded = foldLine(line)
    for (const p of folded.split('\r\n')) {
      expect(octets(p)).toBeLessThanOrEqual(75)
      expect(p).not.toContain('�')
    }
    expect(folded.replace(/\r\n /g, '')).toBe(line)
  })
})

describe('date formatting', () => {
  it('formats dates and UTC timestamps', () => {
    expect(toIcsDate('2026-05-12')).toBe('20260512')
    expect(toIcsDateTime(new Date(Date.UTC(2026, 0, 2, 3, 4, 5)))).toBe('20260102T030405Z')
  })
})

describe('buildBookingsIcs', () => {
  const now = new Date(Date.UTC(2026, 4, 1, 9, 0, 0))

  it('produces a CRLF-terminated calendar with one all-day VEVENT per booking', () => {
    const ics = buildBookingsIcs(
      'Sam, Jo',
      [
        { id: 'r1', check_in: '2026-05-12', check_out: '2026-05-14', adults: 2, children: 1, notes: 'Late; after 9' },
        { id: 'r2', check_in: '2026-06-01', check_out: '2026-06-02', adults: 1, children: null, notes: null },
      ],
      now,
    )
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    expect(ics).toContain('UID:r1@foxgroveroad')
    expect(ics).toContain('DTSTART;VALUE=DATE:20260512')
    expect(ics).toContain('DTEND;VALUE=DATE:20260514')
    expect(ics).toContain('DTSTAMP:20260501T090000Z')
    expect(ics).toContain('X-WR-CALNAME:Foxgrove Road — Sam\\, Jo')
    const unfolded = ics.replace(/\r\n /g, '')
    expect(unfolded).toContain(`DESCRIPTION:2 adults · 1 child · Late${BS}; after 9`)
    expect(unfolded).toContain('DESCRIPTION:1 adult\r\n')
    // No bare LF line endings.
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n')
  })

  it('emits an empty calendar when there are no bookings', () => {
    const ics = buildBookingsIcs('Sam', [], now)
    expect(ics).not.toContain('BEGIN:VEVENT')
  })
})
