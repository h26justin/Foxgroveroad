'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useToast } from '@/components/ui'

type Result = { error?: string; warning?: string } | undefined | void

/**
 * Runs a booking server action from the panel: errors (and soft warnings)
 * become toasts; on success the page data is refreshed and `onSuccess`
 * runs.
 */
export function usePanelRunner() {
  const router = useRouter()
  const toast = useToast()
  const [pending, startTransition] = useTransition()

  function run<R extends Result>(action: () => Promise<R>, onSuccess?: (r: R) => void) {
    startTransition(async () => {
      const r = await action()
      if (r?.error) {
        toast.error(r.error)
        return
      }
      if (r?.warning) toast.info(r.warning)
      router.refresh()
      onSuccess?.(r)
    })
  }

  return { run, pending, toast }
}
