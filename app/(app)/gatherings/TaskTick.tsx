'use client'

import { useOptimistic, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useToast } from '@/components/ui'
import { tickTask } from './actions'

export function TaskTick({ id, title, done }: { id: string; title: string; done: boolean }) {
  const [shown, setShown] = useOptimistic(done)
  const [, start] = useTransition()
  const toast = useToast()
  const router = useRouter()
  return (
    <label className="flex items-start gap-3 flex-1 min-w-0 text-sm" style={{ cursor: 'pointer', paddingBlock: 8 }}>
      <input
        type="checkbox"
        checked={shown}
        style={{ width: 20, height: 20, flex: 'none' }}
        onChange={(e) => {
          const next = e.target.checked
          start(async () => {
            setShown(next)
            const r = await tickTask(id, next).catch(() => ({ error: 'That didn’t save. Try again.' }))
            if (r.error) toast.error(r.error)
            router.refresh()
          })
        }}
      />
      <span style={shown ? { textDecoration: 'line-through', color: 'var(--color-muted)' } : undefined}>{title}</span>
    </label>
  )
}
