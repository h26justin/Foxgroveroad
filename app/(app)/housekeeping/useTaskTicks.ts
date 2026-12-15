'use client'

import { startTransition, useOptimistic } from 'react'
import { useToast } from '@/components/ui'
import { markTaskComplete, undoTaskComplete } from './actions'
import type { Completion, DueTask } from './types'

type TickState = { dueTasks: DueTask[]; completions: Completion[] }
type TickOp =
  | { type: 'tick'; taskId: string }
  | { type: 'untick'; completionId: string; restoreTask?: DueTask }

function applyOp(state: TickState, op: TickOp): TickState {
  if (op.type === 'tick') {
    return { ...state, dueTasks: state.dueTasks.filter((t) => t.id !== op.taskId) }
  }
  return {
    dueTasks:
      op.restoreTask && !state.dueTasks.some((t) => t.id === op.restoreTask!.id)
        ? [op.restoreTask, ...state.dueTasks]
        : state.dueTasks,
    completions: state.completions.filter((c) => c.id !== op.completionId),
  }
}

/**
 * Tick / untick with instant feedback on the cleaner's phone. The server
 * props stay the source of truth: useOptimistic layers the pending change
 * on top while the action runs, and the action's revalidatePath brings
 * fresh props back in the same transition. On error the optimistic change
 * simply falls away and a toast explains.
 */
export function useTaskTicks({
  dueTasks,
  completions,
  canTick,
  onTurnoverTicked,
}: {
  dueTasks: DueTask[]
  completions: Completion[]
  canTick: boolean
  /** Called with the new completion id after a turnover task is ticked. */
  onTurnoverTicked?: (completionId: string, task: DueTask) => void
}) {
  const toast = useToast()
  const [state, addOptimistic] = useOptimistic<TickState, TickOp>({ dueTasks, completions }, applyOp)

  const untick = (completionId: string, restoreTask?: DueTask) => {
    startTransition(async () => {
      addOptimistic({ type: 'untick', completionId, restoreTask })
      const result = await undoTaskComplete(completionId)
      if (result.error) toast.error(result.error)
      else if (!restoreTask) toast.info('Tick removed')
    })
  }

  const tick = (task: DueTask) => {
    if (!canTick) return
    startTransition(async () => {
      addOptimistic({ type: 'tick', taskId: task.id })
      const result = await markTaskComplete(task.id)
      const completionId = result.completionId
      if (result.error || !completionId) {
        toast.error(result.error || 'Could not complete task')
        return
      }
      if (task.task_kind === 'turnover') onTurnoverTicked?.(completionId, task)
      toast.success('Marked complete', { onUndo: () => untick(completionId, task) })
    })
  }

  return {
    dueTasks: state.dueTasks,
    completions: state.completions,
    tick,
    /** Undo an arbitrary completion (per-row Undo in "Completed today"). */
    undoCompletion: (c: Completion) => untick(c.id),
  }
}
