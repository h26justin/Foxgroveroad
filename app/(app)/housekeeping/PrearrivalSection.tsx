'use client'

import { startTransition, useOptimistic } from 'react'
import { ConciergeBell } from 'lucide-react'
import { Icon, useToast } from '@/components/ui'
import { diffDaysISO, todayISO } from '@/lib/dates'
import { togglePrearrivalCheck } from '../house/actions'
import type { PrearrivalInfo } from './types'

/** Pre-arrival prep checklist inside a room body (optimistic ticks). */
export default function PrearrivalSection({
  roomId,
  prearrival,
  canTick,
}: {
  roomId: string
  prearrival: PrearrivalInfo
  canTick: boolean
}) {
  const toast = useToast()
  const [checked, toggleOptimistic] = useOptimistic(
    prearrival.checkedTemplateIds,
    (ids: string[], templateId: string) =>
      ids.includes(templateId) ? ids.filter((id) => id !== templateId) : [...ids, templateId],
  )

  const daysUntil = diffDaysISO(todayISO(), prearrival.check_in)
  const arrivalLabel = daysUntil === 0 ? 'today' : daysUntil === 1 ? 'tomorrow' : `in ${daysUntil} days`
  const dateLabel = new Date(prearrival.check_in + 'T00:00:00').toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })

  function toggle(templateId: string) {
    if (!canTick) return
    const wasChecked = checked.includes(templateId)
    startTransition(async () => {
      toggleOptimistic(templateId)
      const result = await togglePrearrivalCheck(prearrival.request_id, templateId, roomId, !wasChecked)
      if (result?.error) toast.error(result.error)
    })
  }

  const templates = [...prearrival.templates].sort((a, b) => a.position - b.position)

  return (
    <div className="fg-prearrival-section">
      <div className="fg-prearrival-header">
        <div>
          <div className="fg-prearrival-title inline-flex items-center gap-1.5">
            <Icon icon={ConciergeBell} size={16} /> Prep for {prearrival.guest_label}
          </div>
          <div className="fg-prearrival-meta">
            arriving {arrivalLabel} · {dateLabel} · {checked.length} of {templates.length} done
          </div>
        </div>
      </div>
      <div className="fg-prearrival-list">
        {templates.map((t) => {
          const isChecked = checked.includes(t.id)
          return (
            <label key={t.id} className="fg-prearrival-row">
              <input type="checkbox" checked={isChecked} onChange={() => toggle(t.id)} disabled={!canTick} />
              <span className={isChecked ? 'is-done' : ''}>{t.name}</span>
            </label>
          )
        })}
      </div>
    </div>
  )
}
