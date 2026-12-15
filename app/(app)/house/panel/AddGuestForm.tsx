'use client'

import { useState } from 'react'
import { floorLabel } from '@/lib/floors'
import { addGuestToBookingList } from '../actions'
import { groupBy } from './panel-model'
import { usePanelRunner } from './usePanelRunner'
import type { LinkableProfile, PanelRoom, PickerGuest } from './types'

const TAB_BTN = { width: 'auto', padding: '4px 10px', fontSize: 12 } as const
const FIELD = { fontSize: 13, marginBottom: 8 } as const

/**
 * Inline "+ Add guest" form: pick a saved guest or create a new one
 * (optionally linked to an account), and optionally auto-assign them to a
 * room in the same submit.
 */
export default function AddGuestForm({
  requestId,
  rooms,
  pickableGuests,
  linkableProfiles,
  onClose,
}: {
  requestId: string
  rooms: PanelRoom[]
  pickableGuests: PickerGuest[]
  linkableProfiles: LinkableProfile[]
  onClose: () => void
}) {
  const { run } = usePanelRunner()
  const [mode, setMode] = useState<'pick' | 'new'>('pick')
  const [pickGuestId, setPickGuestId] = useState('')
  const [newGuestName, setNewGuestName] = useState('')
  const [linkProfileId, setLinkProfileId] = useState('')
  const [roomId, setRoomId] = useState('')

  function submit() {
    const fd = new FormData()
    fd.append('request_id', requestId)
    if (mode === 'pick') {
      if (!pickGuestId) return
      fd.append('guest_id', pickGuestId)
    } else {
      if (!newGuestName.trim()) return
      fd.append('full_name', newGuestName.trim())
      if (linkProfileId) fd.append('link_profile_id', linkProfileId)
    }
    if (roomId) fd.append('room_id', roomId)
    onClose()
    run(() => addGuestToBookingList(fd))
  }

  return (
    <div
      className="mb-3 p-3"
      style={{ border: '1px solid var(--color-warm)', borderRadius: 8, background: 'var(--color-cream)' }}
    >
      <div className="flex gap-2 mb-2">
        <button
          type="button"
          onClick={() => setMode('pick')}
          className={mode === 'pick' ? 'fg-btn-gold' : 'fg-btn-ghost'}
          style={TAB_BTN}
        >
          Pick saved
        </button>
        <button
          type="button"
          onClick={() => setMode('new')}
          className={mode === 'new' ? 'fg-btn-gold' : 'fg-btn-ghost'}
          style={TAB_BTN}
        >
          + New guest
        </button>
        <button type="button" onClick={onClose} className="fg-btn-ghost" style={{ ...TAB_BTN, marginLeft: 'auto' }}>
          Cancel
        </button>
      </div>

      {mode === 'pick' ? (
        <select
          value={pickGuestId}
          onChange={(e) => setPickGuestId(e.target.value)}
          className="fg-input"
          style={FIELD}
          aria-label="Saved guest"
        >
          <option value="">— pick a saved guest —</option>
          {pickableGuests.map((g) => (
            <option key={g.id} value={g.id}>
              {g.full_name}
              {g.linked ? ` (${g.role})` : ''}
            </option>
          ))}
        </select>
      ) : (
        <>
          <input
            type="text"
            value={newGuestName}
            onChange={(e) => setNewGuestName(e.target.value)}
            placeholder="Guest's full name"
            maxLength={200}
            className="fg-input"
            style={FIELD}
            aria-label="Guest's full name"
          />
          {linkableProfiles.length > 0 && (
            <select
              value={linkProfileId}
              onChange={(e) => setLinkProfileId(e.target.value)}
              className="fg-input"
              style={FIELD}
              aria-label="Link to account (optional)"
            >
              <option value="">— link to account (optional) —</option>
              {linkableProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} ({p.role})
                </option>
              ))}
            </select>
          )}
        </>
      )}

      <RoomPicker rooms={rooms} value={roomId} onChange={setRoomId} />
      <button
        type="button"
        onClick={submit}
        disabled={mode === 'pick' ? !pickGuestId : !newGuestName.trim()}
        className="fg-btn-gold text-xs mt-2"
        style={{ width: 'auto', padding: '6px 14px' }}
      >
        {mode === 'pick'
          ? roomId
            ? 'Add & assign'
            : 'Add to booking'
          : roomId
            ? 'Create, add & assign'
            : 'Create & add'}
      </button>
    </div>
  )
}

/** Optional room to auto-assign the new guest to, grouped by floor. */
function RoomPicker({
  rooms,
  value,
  onChange,
}: {
  rooms: PanelRoom[]
  value: string
  onChange: (id: string) => void
}) {
  const byFloor = groupBy(
    rooms.filter((r) => r.room_type === 'bedroom'),
    (r) => r.floor,
  )
  const floorsDesc = Array.from(byFloor.keys()).sort((a, b) => b - a)
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="fg-input"
      style={FIELD}
      aria-label="Room (optional)"
    >
      <option value="">— Don&rsquo;t auto-assign a bed —</option>
      {floorsDesc.map((floor) => (
        <optgroup key={floor} label={floorLabel(floor)}>
          {(byFloor.get(floor) ?? []).map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
              {r.is_owner_room ? ' (owner only)' : ''}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  )
}
