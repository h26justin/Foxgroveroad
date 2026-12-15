/**
 * Pure booking rules shared by the booking server actions. No I/O here so
 * everything is unit-tested in lib/bookings/logic.test.ts.
 */

/** Standard return shape for result-returning booking actions. */
export type ActionResult<Extra extends object = object> = {
  ok?: true
  error?: string
} & Extra

/**
 * Translate a raw Postgres / Supabase error message into something a
 * non-technical user can act on. Covers the trigger-based overlap
 * protection and FK violations.
 */
export function friendlyError(message: string | undefined | null): string {
  if (!message) return 'Something went wrong.'
  // The DB trigger raises e.g.:
  //   "Bed 3a84569e-... already has an approved booking overlapping these dates"
  if (/already has an approved booking/i.test(message)) {
    return 'That bed already has another booking on those dates.'
  }
  if (/violates foreign key/i.test(message)) {
    return 'That booking or bed no longer exists.'
  }
  if (/duplicate key/i.test(message)) {
    return 'That guest is already in this booking.'
  }
  return message
}

/** True when Postgres reported a unique-constraint violation. */
export function isDuplicateError(message: string | null | undefined): boolean {
  return (message ?? '').toLowerCase().includes('duplicate')
}

/** Validate adults/children counts from a form. */
export function parseGuestCounts(
  adultsRaw: string,
  childrenRaw: string,
): { adults: number; children: number } | { error: string } {
  const adults = parseInt(adultsRaw, 10)
  const children = parseInt(childrenRaw, 10)
  if (!Number.isFinite(adults) || adults < 1 || adults > 20) {
    return { error: 'Adults must be between 1 and 20' }
  }
  if (!Number.isFinite(children) || children < 0 || children > 20) {
    return { error: 'Children must be between 0 and 20' }
  }
  return { adults, children }
}

/** Validate a YYYY-MM-DD check-in / check-out pair. */
export function validateStayDates(
  checkIn: string,
  checkOut: string,
): string | null {
  if (!checkIn || !checkOut) return 'Missing dates'
  if (checkIn >= checkOut) return 'Check-out must be after check-in'
  return null
}

export type GuestSlot =
  | { kind: 'existing'; guestId: string; roomId: string | null }
  | {
      kind: 'new'
      name: string
      linkProfileId: string | null
      roomId: string | null
    }

const MAX_GUESTS = 30
const MAX_NAME = 200

function str(v: unknown): string | null {
  return typeof v === 'string' && v ? v : null
}

/**
 * Parse the JSON `guests` payload of the admin "new booking" form into
 * ordered slots. Each entry is either `{ guest_id }` (existing guest) or
 * `{ full_name, link_profile_id? }` (new guest), optionally with `room_id`.
 */
export function parseGuestSlots(
  json: string,
): { slots: GuestSlot[] } | { error: string } {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return { error: 'Invalid guests payload' }
  }
  if (!Array.isArray(raw)) return { error: 'Invalid guests payload' }
  if (raw.length === 0) return { error: 'Add at least one guest staying' }
  if (raw.length > MAX_GUESTS) {
    return { error: 'That is a lot of guests — maximum 30' }
  }

  const slots: GuestSlot[] = []
  for (const item of raw) {
    const entry = (item && typeof item === 'object' ? item : {}) as Record<
      string,
      unknown
    >
    const roomId = str(entry.room_id)
    const guestId = str(entry.guest_id)
    const fullName = typeof entry.full_name === 'string' ? entry.full_name.trim() : ''
    if (guestId) {
      slots.push({ kind: 'existing', guestId, roomId })
    } else if (fullName) {
      if (fullName.length > MAX_NAME) {
        return { error: `Name "${fullName.slice(0, 30)}…" is too long` }
      }
      slots.push({
        kind: 'new',
        name: fullName,
        linkProfileId: str(entry.link_profile_id),
        roomId,
      })
    } else {
      return { error: 'Empty guest entry — type a name or pick from the list' }
    }
  }
  return { slots }
}

type BedOption = { id: string; bed_type: string }
type Occupant = { bed_id: string | null; request_id: string | null }

/**
 * Bed ids that block a move: overlapping bookings on DIFFERENT requests.
 * Couples sharing a bed within the same request is allowed (mirrors the
 * DB trigger). Rows with a null request on either side are treated
 * conservatively as conflicts.
 */
export function conflictingBedIds(
  overlapping: Occupant[],
  movingRequestId: string | null,
): Set<string> {
  const out = new Set<string>()
  for (const c of overlapping) {
    if (!c.bed_id) continue
    if (!c.request_id || !movingRequestId || c.request_id !== movingRequestId) {
      out.add(c.bed_id)
    }
  }
  return out
}

/**
 * Pick the bed a dragged booking should land on in the target room:
 *  1. same room → keep the current bed if it is free
 *  2. otherwise a free bed of the same type
 *  3. otherwise any free bed
 * Returns null when every bed in the room is taken.
 */
export function chooseBedForMove({
  candidates,
  blocked,
  currentRoomId,
  currentBedId,
  currentBedType,
  targetRoomId,
}: {
  candidates: BedOption[]
  blocked: Set<string>
  currentRoomId: string | null
  currentBedId: string | null
  currentBedType: string | null
  targetRoomId: string
}): string | null {
  if (currentRoomId === targetRoomId && currentBedId && !blocked.has(currentBedId)) {
    return currentBedId
  }
  const sameType = candidates.find(
    (b) => b.bed_type === currentBedType && !blocked.has(b.id),
  )
  if (sameType) return sameType.id
  return candidates.find((b) => !blocked.has(b.id))?.id ?? null
}

/** Next free `position` given the current highest (or none). */
export function nextPosition(rows: { position: number }[] | null | undefined): number {
  return (rows?.[0]?.position ?? -1) + 1
}
