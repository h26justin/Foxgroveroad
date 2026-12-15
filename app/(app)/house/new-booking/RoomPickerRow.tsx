import { floorLabel } from '@/lib/floors'
import type { Room } from './types'

/** Optional per-guest room (auto-picks a bed on submit). */
export function RoomPickerRow({
  rooms,
  value,
  onChange,
}: {
  rooms: Room[]
  value: string
  onChange: (id: string) => void
}) {
  const byFloor = new Map<number, Room[]>()
  for (const r of rooms) {
    if (!byFloor.has(r.floor)) byFloor.set(r.floor, [])
    byFloor.get(r.floor)!.push(r)
  }
  const floorsDesc = Array.from(byFloor.keys()).sort((a, b) => b - a)
  return (
    <div className="mt-1">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="fg-input"
        style={{ fontSize: 13 }}
        aria-label="Room (optional auto-assign)"
      >
        <option value="">— Pick a room (optional, auto-picks bed) —</option>
        {floorsDesc.map((floor) => (
          <optgroup key={floor} label={floorLabel(floor)}>
            {byFloor.get(floor)!.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
                {r.is_owner_room ? ' (owner only)' : ''}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  )
}
