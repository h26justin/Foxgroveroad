/**
 * Minimal iCalendar (RFC 5545) helpers for the per-user bookings feed at
 * /api/calendar/<token>. Pure functions — unit-tested in lib/ics.test.ts.
 */

export type IcsBookingRow = {
  id: string
  check_in: string
  check_out: string
  adults: number
  children: number | null
  notes: string | null
}

/** Build the per-user approved-bookings feed (all-day events). */
export function buildBookingsIcs(
  userName: string,
  requests: IcsBookingRow[],
  now: Date = new Date(),
): string {
  const stamp = toIcsDateTime(now)
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Foxgrove Road//Bookings Feed//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:Foxgrove Road — ${escapeText(userName)}`,
    'X-WR-CALDESC:Approved bookings at Foxgrove Road',
  ]

  for (const r of requests) {
    const desc: string[] = []
    desc.push(`${r.adults} adult${r.adults === 1 ? '' : 's'}`)
    if (r.children && r.children > 0) {
      desc.push(`${r.children} child${r.children === 1 ? '' : 'ren'}`)
    }
    if (r.notes) desc.push(r.notes)

    lines.push(
      'BEGIN:VEVENT',
      `UID:${r.id}@foxgroveroad`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${toIcsDate(r.check_in)}`,
      `DTEND;VALUE=DATE:${toIcsDate(r.check_out)}`,
      `SUMMARY:${escapeText(`Foxgrove Road — ${userName}`)}`,
      `DESCRIPTION:${escapeText(desc.join(' · '))}`,
      'END:VEVENT',
    )
  }

  lines.push('END:VCALENDAR')
  return lines.map(foldLine).join('\r\n') + '\r\n'
}

/**
 * RFC 5545 §3.1: lines SHOULD NOT exceed 75 octets (excluding CRLF).
 * Longer lines are split and each continuation starts with a single
 * space. Splits on UTF-8 octet boundaries without breaking a multi-byte
 * character.
 */
export function foldLine(line: string): string {
  const enc = new TextEncoder()
  if (enc.encode(line).length <= 75) return line
  const parts: string[] = []
  let current = ''
  let currentBytes = 0
  let limit = 75 // first line 75; continuations 74 + the leading space
  for (const ch of line) {
    const n = enc.encode(ch).length
    if (currentBytes + n > limit) {
      parts.push(current)
      current = ''
      currentBytes = 0
      limit = 74
    }
    current += ch
    currentBytes += n
  }
  parts.push(current)
  return parts.join('\r\n ')
}

/** YYYY-MM-DD → YYYYMMDD. */
export function toIcsDate(iso: string): string {
  return iso.replace(/-/g, '')
}

/** Date → YYYYMMDDTHHMMSSZ (UTC). */
export function toIcsDateTime(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    d.getUTCFullYear().toString() +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    'T' +
    pad(d.getUTCHours()) +
    pad(d.getUTCMinutes()) +
    pad(d.getUTCSeconds()) +
    'Z'
  )
}

/** RFC 5545 text escaping. */
export function escapeText(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}
