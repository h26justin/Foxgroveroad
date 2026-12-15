'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { requireAdmin } from '@/lib/auth'

/**
 * Parse the simplified `schedule` form field. It's either:
 *   - 'turnaround' (special)
 *   - a positive integer string (number of days)
 */
function parseSchedule(raw: string): {
  isTurnaround: boolean
  frequencyDays: number | null
  taskKind: 'turnover' | 'recurring' | 'occupied_only' | null
  error?: string
} {
  if (raw === 'turnaround') {
    return {
      isTurnaround: true,
      frequencyDays: null,
      taskKind: 'turnover',
    }
  }
  const days = parseInt(raw, 10)
  if (!Number.isFinite(days) || days < 1) {
    return {
      isTurnaround: false,
      frequencyDays: null,
      taskKind: null,
      error: 'Pick a schedule for the task',
    }
  }
  // For numeric schedules, leave task_kind unchanged on edit (don't
  // accidentally re-classify a task someone has already set to 'occupied_only').
  return { isTurnaround: false, frequencyDays: days, taskKind: null }
}

export async function updateTaskTemplate(formData: FormData) {
  await requireAdmin()
  const supabase = await createClient()

  const taskId = String(formData.get('task_id') ?? '')
  const originalRoomId = String(formData.get('room_id_original') ?? '')
  const newRoomId = String(formData.get('room_id') ?? '')
  const name = String(formData.get('name') ?? '').trim()
  const scheduleRaw = String(formData.get('schedule') ?? '')
  const notesRaw = String(formData.get('notes') ?? '').trim()

  const back = `/admin/rooms/${originalRoomId}/tasks/${taskId}`

  if (!taskId) {
    redirect(`/admin/rooms?error=${encodeURIComponent('Missing task id')}`)
  }
  if (!name) {
    redirect(`${back}?error=${encodeURIComponent('Task name is required')}`)
  }
  if (!newRoomId) {
    redirect(`${back}?error=${encodeURIComponent('Room is required')}`)
  }

  const sched = parseSchedule(scheduleRaw)
  if (sched.error) {
    redirect(`${back}?error=${encodeURIComponent(sched.error)}`)
  }

  const updatePayload: {
    room_id: string
    name: string
    frequency_days: number | null
    is_turnaround: boolean
    notes: string | null
    task_kind?: string
  } = {
    room_id: newRoomId,
    name,
    frequency_days: sched.frequencyDays,
    is_turnaround: sched.isTurnaround,
    notes: notesRaw || null,
  }
  // If the schedule change implies a kind change (e.g. switching to/from
  // 'turnaround'), apply it. Numeric schedule changes don't override kind.
  if (sched.taskKind) {
    updatePayload.task_kind = sched.taskKind
  }

  const { error } = await supabase
    .from('task_templates')
    .update(updatePayload)
    .eq('id', taskId)

  if (error) {
    redirect(`${back}?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath(`/admin/rooms/${originalRoomId}`)
  revalidatePath('/admin/rooms')
  if (newRoomId !== originalRoomId) {
    revalidatePath(`/admin/rooms/${newRoomId}`)
    redirect(`/admin/rooms/${newRoomId}/tasks/${taskId}?saved=1`)
  }
  redirect(`${back}?saved=1`)
}

export async function deleteTaskTemplate(formData: FormData) {
  await requireAdmin()
  const supabase = await createClient()

  const taskId = String(formData.get('task_id') ?? '')
  const roomId = String(formData.get('room_id') ?? '')

  if (!taskId || !roomId) {
    redirect(
      `/admin/rooms?error=${encodeURIComponent('Missing task or room id')}`
    )
  }

  const { error } = await supabase
    .from('task_templates')
    .delete()
    .eq('id', taskId)

  if (error) {
    redirect(
      `/admin/rooms/${roomId}/tasks/${taskId}?error=${encodeURIComponent(
        error.message
      )}`
    )
  }

  revalidatePath(`/admin/rooms/${roomId}`)
  revalidatePath('/admin/rooms')
  redirect(`/admin/rooms/${roomId}?deleted=1`)
}
