'use client'

import { useState, type PointerEvent } from 'react'
import { BedDouble } from 'lucide-react'
import { Icon, useConfirm } from '@/components/ui'
import { floorLabel } from '@/lib/floors'
import { addGuestToFirstAvailableBed, movePillToBed, removeGuest, renameGuest } from '../actions'
import PanelPill from './PanelPill'
import { usePanelRunner } from './usePanelRunner'
import type { PanelBooking, PanelRoom } from './types'

type PillDrag = { bookingId: string; name: string; offsetX: number; offsetY: number; x: number; y: number }

/**
 * Bed grid for an approved booking: drag guest pills between beds, tap a
 * pill to rename, × to remove, plus the legacy free-text pill.
 */
export default function BedAssignments({
  requestId,
  assignedCount,
  totalSlots,
  roomsByFloor,
  floorOrder,
  bookingsByBed,
  blockedBedOccupant,
  bookingsForRequest,
}: {
  requestId: string
  assignedCount: number
  totalSlots: number
  roomsByFloor: Map<number, PanelRoom[]>
  floorOrder: number[]
  bookingsByBed: Map<string, PanelBooking[]>
  blockedBedOccupant: Map<string, string>
  bookingsForRequest: PanelBooking[]
}) {
  const confirm = useConfirm()
  const { run, toast } = usePanelRunner()
  const [drag, setDrag] = useState<PillDrag | null>(null)
  const [hoveredBedId, setHoveredBedId] = useState<string | null>(null)
  const [freeTextOpen, setFreeTextOpen] = useState(false)
  const [freeTextName, setFreeTextName] = useState('')

  function onPillDown(e: PointerEvent, bookingId: string, name: string) {
    e.preventDefault()
    const el = e.currentTarget as HTMLElement
    const r = el.getBoundingClientRect()
    el.setPointerCapture(e.pointerId)
    setDrag({ bookingId, name, offsetX: e.clientX - r.left, offsetY: e.clientY - r.top, x: e.clientX, y: e.clientY })
  }

  function onPillMove(e: PointerEvent) {
    if (!drag) return
    e.preventDefault()
    setDrag((prev) => (prev ? { ...prev, x: e.clientX, y: e.clientY } : prev))
    const bedEl = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-panel-bed-id]')
    const bedId = bedEl?.dataset.panelBedId ?? null
    setHoveredBedId(bedId && !blockedBedOccupant.has(bedId) ? bedId : null)
  }

  function onPillUp(e: PointerEvent) {
    if (!drag) return
    try {
      ;(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId)
    } catch {
      /* already released */
    }
    const bedId = hoveredBedId
    const bookingId = drag.bookingId
    setDrag(null)
    setHoveredBedId(null)
    if (!bedId) return
    const cur = bookingsForRequest.find((b) => b.id === bookingId)
    if (!cur || cur.bed_id === bedId) return
    const occupant = blockedBedOccupant.get(bedId)
    if (occupant) {
      toast.error(`That bed is already taken by ${occupant}.`)
      return
    }
    run(() => movePillToBed(bookingId, bedId))
  }

  function rename(bookingId: string, newName: string) {
    const trimmed = newName.trim()
    if (trimmed) run(() => renameGuest(bookingId, trimmed))
  }

  async function remove(bookingId: string, name: string) {
    const ok = await confirm({
      title: `Remove ${name} from this booking?`,
      confirmLabel: 'Remove',
      tone: 'danger',
    })
    if (ok) run(() => removeGuest(bookingId))
  }

  function addFreeText() {
    const name = freeTextName.trim()
    if (!name) return
    setFreeTextOpen(false)
    setFreeTextName('')
    run(() => addGuestToFirstAvailableBed(requestId, name))
  }

  return (
    <div className="fg-panel-section">
      <div className="flex items-center justify-between mb-2">
        <h3 className="fg-section-label" style={{ marginBottom: 0 }}>
          Bed assignments ({assignedCount} of {totalSlots || '?'})
        </h3>
        <button
          type="button"
          onClick={() => setFreeTextOpen((v) => !v)}
          className="fg-btn-ghost text-xs"
          style={{ width: 'auto', padding: '6px 10px' }}
          title="Legacy: add a free-text guest pill direct to an empty bed"
          aria-expanded={freeTextOpen}
        >
          + Free-text pill
        </button>
      </div>

      {freeTextOpen && (
        <form
          className="flex gap-2 mb-3"
          onSubmit={(e) => {
            e.preventDefault()
            addFreeText()
          }}
        >
          <input
            autoFocus
            value={freeTextName}
            onChange={(e) => setFreeTextName(e.target.value)}
            placeholder="Guest name"
            aria-label="Guest name"
            maxLength={200}
            className="fg-input"
            style={{ fontSize: 13 }}
          />
          <button
            type="submit"
            disabled={!freeTextName.trim()}
            className="fg-btn-gold text-xs"
            style={{ width: 'auto', padding: '6px 12px' }}
          >
            Add
          </button>
        </form>
      )}

      <p className="text-xs fg-mono mb-3" style={{ color: 'var(--color-muted)' }}>
        Drag a guest pill onto a bed. Tap to rename, × to remove.
      </p>

      {floorOrder.map((floor) => (
        <div key={floor} className="mb-3">
          <div className="text-[10px] fg-mono mb-1" style={{ color: 'var(--color-muted)' }}>
            {floorLabel(floor)}
          </div>
          <div className="space-y-2">
            {(roomsByFloor.get(floor) ?? []).map((r) => (
              <div key={r.id} className="fg-panel-room">
                <div
                  className="text-sm mb-2 flex items-center gap-1.5"
                  style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-ink)' }}
                >
                  <Icon icon={BedDouble} size={16} /> {r.name}
                </div>
                <div className="space-y-1">
                  {r.beds.length === 0 ? (
                    <div className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
                      (no beds)
                    </div>
                  ) : (
                    r.beds.map((bed) => {
                      const pills = bookingsByBed.get(bed.id) ?? []
                      const blockedBy = blockedBedOccupant.get(bed.id) ?? null
                      return (
                        <div
                          key={bed.id}
                          data-panel-bed-id={bed.id}
                          className={[
                            'fg-panel-bed',
                            blockedBy ? 'is-blocked' : '',
                            hoveredBedId === bed.id ? 'is-hovered' : '',
                            drag && !blockedBy ? 'is-dropzone' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                        >
                          <div className="fg-panel-bed-label">
                            {bed.name}
                            <span className="fg-panel-bed-type">{bed.bed_type}</span>
                            {blockedBy && <span className="fg-panel-bed-blocked">{blockedBy}</span>}
                          </div>
                          <div className="fg-panel-bed-pills">
                            {pills.length === 0 && (
                              <span
                                className="fg-panel-bed-empty"
                                style={blockedBy ? { fontStyle: 'italic' } : undefined}
                              >
                                {blockedBy ? 'booked by another' : 'empty'}
                              </span>
                            )}
                            {pills.map((p) => (
                              <PanelPill
                                key={p.id}
                                bookingId={p.id}
                                name={p.guest_name ?? 'Guest'}
                                onPointerDown={onPillDown}
                                onPointerMove={onPillMove}
                                onPointerUp={onPillUp}
                                onRename={rename}
                                onRemove={remove}
                              />
                            ))}
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      {drag && (
        <div
          className="fg-panel-pill-ghost"
          style={{ left: drag.x - drag.offsetX, top: drag.y - drag.offsetY }}
          aria-hidden
        >
          {drag.name}
        </div>
      )}
    </div>
  )
}
