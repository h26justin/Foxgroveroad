import {
  Backpack,
  BedDouble,
  MessageCircle,
  MessageSquare,
  TriangleAlert,
  Utensils,
  type LucideIcon,
} from 'lucide-react'
import { Icon } from '@/components/ui'
import { hasAnyNotes } from './panel-model'
import { AGE_LABEL, SLEEP_LABEL, type ChildRow, type PanelRequest, type RequesterNotes } from './types'

/** Admin-only summary of the requester's saved guest notes. */
export function RequesterNotesSection({
  requesterName,
  notes,
}: {
  requesterName: string | null
  notes: RequesterNotes
}) {
  if (!hasAnyNotes(notes)) return null
  return (
    <div className="fg-panel-section">
      <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
        <h3 className="fg-section-label" style={{ marginBottom: 0 }}>
          About {requesterName ?? 'this guest'}
        </h3>
        <a
          href={`/admin/guests/${notes.guest_id}`}
          className="text-xs fg-mono"
          style={{ color: 'var(--color-blue)', textDecoration: 'underline', textUnderlineOffset: 3 }}
        >
          Edit guest →
        </a>
      </div>
      <div className="space-y-2">
        {notes.allergies && <NoteRow icon={TriangleAlert} label="Allergies" text={notes.allergies} emphasis />}
        {notes.dietary_notes && <NoteRow icon={Utensils} label="Dietary" text={notes.dietary_notes} />}
        {notes.room_preference && <NoteRow icon={BedDouble} label="Room" text={notes.room_preference} />}
        {notes.things_they_bring && <NoteRow icon={Backpack} label="Brings" text={notes.things_they_bring} />}
        {notes.general_notes && <NoteRow icon={MessageCircle} label="Notes" text={notes.general_notes} />}
      </div>
    </div>
  )
}

function NoteRow({
  icon,
  label,
  text,
  emphasis,
}: {
  icon: LucideIcon
  label: string
  text: string
  emphasis?: boolean
}) {
  return (
    <div
      className="text-sm px-3 py-2 rounded"
      style={{
        background: emphasis ? 'var(--color-warn-soft)' : 'var(--color-cream)',
        color: emphasis ? 'var(--color-amber)' : 'var(--color-ink)',
      }}
    >
      <span className="inline-flex items-center gap-1" style={{ fontWeight: 600, marginRight: 6 }}>
        <Icon icon={icon} size={14} /> {label}:
      </span>
      <span style={{ color: emphasis ? 'var(--color-ink)' : 'inherit' }}>{text}</span>
    </div>
  )
}

/** Adults/children makeup, cot warning and the requester's note. */
export function GroupSection({
  request,
  adultsLine,
  childrenForRequest,
  cotsNeeded,
  cotShortfall,
  cotCapableOccupied,
}: {
  request: PanelRequest
  adultsLine: string
  childrenForRequest: ChildRow[]
  cotsNeeded: number
  cotShortfall: number
  cotCapableOccupied: number
}) {
  return (
    <div className="fg-panel-section">
      <h3 className="fg-section-label mb-2">Group</h3>
      <div className="text-sm" style={{ color: 'var(--color-ink)' }}>
        {adultsLine}
      </div>

      {childrenForRequest.length > 0 && (
        <ul className="mt-2 space-y-1">
          {childrenForRequest.map((c, i) => (
            <li key={c.id} className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
              Child {i + 1}: {AGE_LABEL[c.age_band]} · {SLEEP_LABEL[c.sleep_arrangement]}
            </li>
          ))}
        </ul>
      )}

      {cotsNeeded > 0 && cotShortfall > 0 && (
        <div
          className="text-xs fg-mono mt-3 p-2 rounded flex items-start gap-1.5"
          style={{ background: 'var(--color-warn-soft)', color: 'var(--color-amber)' }}
        >
          <Icon icon={TriangleAlert} size={14} />
          <span>
            {cotsNeeded} cot{cotsNeeded === 1 ? '' : 's'} needed but only {cotCapableOccupied} cot-capable room
            {cotCapableOccupied === 1 ? '' : 's'} assigned. Move a guest to a cot-capable room.
          </span>
        </div>
      )}

      {request.notes && (
        <div
          className="text-sm mt-3 px-3 py-2 rounded flex items-start gap-2"
          style={{ background: 'var(--color-cream)', color: 'var(--color-ink)' }}
        >
          <Icon icon={MessageSquare} size={16} label="Note" />
          <span>{request.notes}</span>
        </div>
      )}
    </div>
  )
}
