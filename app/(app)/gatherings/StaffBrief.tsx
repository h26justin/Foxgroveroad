import { formatDateShort } from '@/lib/dates'
import { fmtTime } from '@/lib/gatherings/logic'
import type { TableToLay } from '@/lib/gatherings/data'
import type { GatheringTask } from '@/lib/types/gatherings'
import { SettingList } from './SettingList'
import { TaskTick } from './TaskTick'

/** Housekeeping page: tables to lay and gathering jobs, today and tomorrow. */
export default function StaffBrief({ tasks, tables, today }: { tasks: GatheringTask[]; tables: TableToLay[]; today: string }) {
  if (tasks.length === 0 && tables.length === 0) return null
  const label = (d: string) => (d === today ? 'Today' : d > today ? 'Tomorrow' : `Late, from ${formatDateShort(d)}`)
  return (
    <section className="fg-card p-4 mb-5" aria-labelledby="gathering-brief">
      <h2 id="gathering-brief" className="text-lg mb-2">Getting ready for guests</h2>
      {tasks.length > 0 && (
        <ul className="mb-2">
          {tasks.map((t) => (
            <li key={t.id} style={{ borderTop: '1px solid var(--color-border)' }}>
              <TaskTick id={t.id} title={t.title} done={!!t.done_at} />
              <div className="text-xs pb-2" style={{ paddingLeft: 32, color: t.due_on && t.due_on < today ? 'var(--color-red)' : 'var(--color-muted)' }}>
                {[t.due_on && label(t.due_on), t.notes].filter(Boolean).join(' · ')}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {tables.map((t) => (
          <div key={t.id} className="p-3" style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-control)' }}>
            <h3 className="text-base">Lay the table for {t.covers}</h3>
            <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
              {label(t.day)}: {t.title}{t.at_time && ` at ${fmtTime(t.at_time)}`}{t.lay_by && `. Ready by ${fmtTime(t.lay_by)}`}
              {t.unconfirmed > 0 && `. ${t.unconfirmed} not confirmed`}
            </p>
            {t.table_notes && <p className="text-sm mt-1" style={{ whiteSpace: 'pre-line' }}>{t.table_notes}</p>}
            <SettingList lines={t.lines} />
          </div>
        ))}
      </div>
    </section>
  )
}
