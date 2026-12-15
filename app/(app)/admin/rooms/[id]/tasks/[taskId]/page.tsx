import { Bath, BedDouble, CookingPot, DoorOpen, House, Sofa, UtensilsCrossed, WashingMachine, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { Button, Icon, PageHeader, SubmitButton } from '@/components/ui'
import ConfirmSubmitButton from '../../../../../_confirm-submit'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { updateTaskTemplate, deleteTaskTemplate } from './actions'

const TYPE_META: Record<string, { label: string; icon: LucideIcon }> = {
  bedroom: { label: 'Bedroom', icon: BedDouble },
  bathroom: { label: 'Bathroom', icon: Bath },
  kitchen: { label: 'Kitchen', icon: CookingPot },
  dining: { label: 'Dining', icon: UtensilsCrossed },
  living: { label: 'Living', icon: Sofa },
  utility: { label: 'Utility', icon: WashingMachine },
  common: { label: 'Common', icon: DoorOpen },
  global: { label: 'Global', icon: House },
}

/**
 * The full set of schedule options in one dropdown.
 * Stored as `frequency_days` (or null + is_turnaround=true).
 *
 * `value` is what the form posts. Special value 'turnaround' for non-numeric.
 */
const SCHEDULE_OPTIONS: { value: string; label: string }[] = [
  { value: '1',           label: 'Every day' },
  { value: '2',           label: 'Every 2 days' },
  { value: '3',           label: 'Every 3 days' },
  { value: '5',           label: 'Every 5 days' },
  { value: '7',           label: 'Every week' },
  { value: '14',          label: 'Every 2 weeks' },
  { value: '21',          label: 'Every 3 weeks' },
  { value: '30',          label: 'Every month' },
  { value: '60',          label: 'Every 2 months' },
  { value: '90',          label: 'Every 3 months' },
  { value: '120',         label: 'Every 4 months' },
  { value: '150',         label: 'Every 5 months' },
  { value: '180',         label: 'Every 6 months' },
  { value: '365',         label: 'Every year' },
  { value: 'turnaround',  label: 'On turnaround (between guests)' },
]

/**
 * Pick the best dropdown option for a stored frequency_days value.
 * Falls back to "every 7 days" if no exact match. Returns the option's
 * `value` string.
 */
function pickScheduleValue(days: number | null, isTurnaround: boolean): string {
  if (isTurnaround) return 'turnaround'
  if (days == null) return '7'
  // Try exact match first
  const exact = SCHEDULE_OPTIONS.find((o) => o.value === String(days))
  if (exact) return exact.value
  // Otherwise we'll show a custom option and select it
  return String(days)
}

export default async function AdminTaskEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; taskId: string }>
  searchParams: Promise<{ saved?: string; error?: string }>
}) {
  await requireAdmin()
  const { id: roomId, taskId } = await params
  const { saved, error } = await searchParams
  const supabase = await createClient()

  const { data: task } = await supabase
    .from('task_templates')
    .select('id, name, frequency_days, notes, is_turnaround, room_id')
    .eq('id', taskId)
    .single()

  if (!task) {
    return (
      <div className="fg-card p-8 text-center">
        <p className="text-sm fg-muted">
          Task not found.{' '}
          <Link
            href={`/admin/rooms/${roomId}`}
            className="underline"
            style={{ color: 'var(--color-slate)' }}
          >
            Back to room
          </Link>
        </p>
      </div>
    )
  }

  const { data: allRooms } = await supabase
    .from('rooms')
    .select('id, name, floor, room_type')
    .order('floor', { ascending: false })
    .order('name')

  const currentRoom = (allRooms ?? []).find((r) => r.id === task.room_id)
  const typeMeta = currentRoom
    ? TYPE_META[currentRoom.room_type] ?? TYPE_META.common
    : TYPE_META.common

  const currentScheduleValue = pickScheduleValue(
    task.frequency_days,
    task.is_turnaround
  )
  const isCustomFrequency =
    !task.is_turnaround &&
    task.frequency_days != null &&
    !SCHEDULE_OPTIONS.some((o) => o.value === String(task.frequency_days))

  return (
    <div className="max-w-2xl">
      <PageHeader
        back={{ href: `/admin/rooms/${roomId}`, label: currentRoom?.name ?? 'Back to room' }}
        title={
          <span className="inline-flex items-center gap-2">
            <Icon icon={typeMeta.icon} size={22} className="fg-muted" />
            Edit task
          </span>
        }
        description={task.name}
      />

      {saved && <div className="fg-msg-success mb-4">Saved.</div>}
      {error && <div className="fg-msg-error mb-4">{error}</div>}

      <form
        action={updateTaskTemplate}
        className="fg-card p-5 md:p-7 space-y-5"
      >
        <input type="hidden" name="task_id" value={task.id} />
        <input type="hidden" name="room_id_original" value={roomId} />

        {/* Name */}
        <div>
          <label className="fg-label" htmlFor="edit-name">Name</label>
          <input
            id="edit-name"
            name="name"
            type="text"
            required
            defaultValue={task.name}
            className="fg-input"
          />
        </div>

        {/* Schedule — combined dropdown */}
        <div>
          <label className="fg-label" htmlFor="edit-schedule">
            How often
          </label>
          <select
            id="edit-schedule"
            name="schedule"
            defaultValue={currentScheduleValue}
            className="fg-input"
          >
            {isCustomFrequency && (
              <option value={String(task.frequency_days)}>
                Every {task.frequency_days} days (custom)
              </option>
            )}
            {SCHEDULE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <p className="fg-helptext">
            &ldquo;On turnaround&rdquo; means the task fires when a guest checks out and a
            new one is due — sheets, towels, etc. Everything else repeats on
            its day count.
          </p>
        </div>

        {/* Room */}
        <div>
          <label className="fg-label" htmlFor="edit-room">Room</label>
          <select
            id="edit-room"
            name="room_id"
            defaultValue={task.room_id}
            className="fg-input"
          >
            {(allRooms ?? []).map((r) => {
              const meta = TYPE_META[r.room_type] ?? TYPE_META.common
              return (
                <option key={r.id} value={r.id}>
                  {meta.label} · {r.name}
                </option>
              )
            })}
          </select>
        </div>

        {/* Notes */}
        <div>
          <label className="fg-label" htmlFor="edit-notes">Note</label>
          <textarea
            id="edit-notes"
            name="notes"
            rows={3}
            defaultValue={task.notes ?? ''}
            placeholder="Special instructions, e.g. Use microfibre cloth only"
            className="fg-input"
            style={{ resize: 'vertical' }}
          />
        </div>

        {/* Actions */}
        <div className="flex flex-col-reverse md:flex-row md:items-center md:justify-between gap-3 pt-2">
          <Button href={`/admin/rooms/${roomId}`} variant="ghost">
            Cancel
          </Button>
          <SubmitButton>Save changes</SubmitButton>
        </div>
      </form>

      {/* Delete (separate form to avoid nested forms) */}
      <form action={deleteTaskTemplate} className="mt-6 flex justify-end">
        <input type="hidden" name="task_id" value={task.id} />
        <input type="hidden" name="room_id" value={roomId} />
        <ConfirmSubmitButton
          variant="danger"
          size="sm"
          confirm={{ title: 'Delete this task?', body: task.name, confirmLabel: 'Delete', tone: 'danger' }}
        >
          Delete this task
        </ConfirmSubmitButton>
      </form>
    </div>
  )
}
