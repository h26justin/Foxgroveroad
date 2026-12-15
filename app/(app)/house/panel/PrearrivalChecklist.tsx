'use client'

import { togglePrearrivalCheck } from '../actions'
import { usePanelRunner } from './usePanelRunner'
import type { PanelRoom, PrearrivalTemplate } from './types'

/** Per-room pre-arrival checklist for rooms this booking occupies. */
export default function PrearrivalChecklist({
  requestId,
  rooms,
  templatesByRoom,
  checkedTemplateIds,
}: {
  requestId: string
  rooms: PanelRoom[]
  templatesByRoom: Map<string, PrearrivalTemplate[]>
  checkedTemplateIds: Set<string>
}) {
  const { run } = usePanelRunner()

  return (
    <div className="fg-panel-section">
      <h3 className="fg-section-label mb-2">Pre-arrival checklist</h3>
      <div className="space-y-3">
        {Array.from(templatesByRoom.entries()).map(([roomId, ts]) => {
          const roomName = rooms.find((x) => x.id === roomId)?.name ?? 'Room'
          const done = ts.filter((t) => checkedTemplateIds.has(t.id)).length
          return (
            <div key={roomId}>
              <div className="text-xs fg-mono mb-1" style={{ color: 'var(--color-muted)' }}>
                {roomName} ({done}/{ts.length})
              </div>
              <div className="space-y-1">
                {ts.map((t) => {
                  const isChecked = checkedTemplateIds.has(t.id)
                  return (
                    <label key={t.id} className="fg-panel-check">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => run(() => togglePrearrivalCheck(requestId, t.id, roomId, !isChecked))}
                      />
                      <span className={isChecked ? 'is-done' : ''}>{t.name}</span>
                    </label>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
