'use client'

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Button } from './Button'
import { Dialog } from './Dialog'

export type ConfirmOptions = {
  title: ReactNode
  body?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  /** 'danger' paints the confirm button red (deletes, removals). */
  tone?: 'default' | 'danger'
}

type ConfirmFn = (opts: ConfirmOptions | string) => Promise<boolean>

const ConfirmContext = createContext<ConfirmFn | null>(null)

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void }

/** Mount once (app/(app)/layout.tsx does this via <UIProviders>). */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null)
  const [open, setOpen] = useState(false)
  const confirmRef = useRef<HTMLButtonElement>(null)

  const confirm = useCallback<ConfirmFn>((input) => {
    const opts: ConfirmOptions = typeof input === 'string' ? { title: input } : input
    return new Promise<boolean>((resolve) => {
      setPending((prev) => {
        prev?.resolve(false)
        return { ...opts, resolve }
      })
      setOpen(true)
    })
  }, [])

  const settle = (ok: boolean) => {
    pending?.resolve(ok)
    setOpen(false)
    setPending(null)
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog
        open={open && pending !== null}
        onClose={() => settle(false)}
        title={pending?.title ?? ''}
        size="sm"
        mobile="sheet"
        hideClose
        initialFocusRef={confirmRef}
        footer={
          <>
            <Button variant="ghost" onClick={() => settle(false)}>
              {pending?.cancelLabel ?? 'Cancel'}
            </Button>
            <Button
              ref={confirmRef}
              variant={pending?.tone === 'danger' ? 'danger' : 'primary'}
              onClick={() => settle(true)}
            >
              {pending?.confirmLabel ?? 'Confirm'}
            </Button>
          </>
        }
      >
        {pending?.body ? <div style={{ color: 'var(--color-muted)', fontSize: 15 }}>{pending.body}</div> : undefined}
      </Dialog>
    </ConfirmContext.Provider>
  )
}

/**
 * Promise-based replacement for window.confirm():
 *
 *   const confirm = useConfirm()
 *   if (!(await confirm({ title: 'Delete this task?', tone: 'danger', confirmLabel: 'Delete' }))) return
 *
 * Falls back to window.confirm outside a ConfirmProvider.
 */
export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext)
  if (ctx) return ctx
  return async (input) => {
    const opts = typeof input === 'string' ? { title: input } : input
    const text = [opts.title, opts.body].filter((x) => typeof x === 'string').join('\n\n')
    return typeof window !== 'undefined' ? window.confirm(text) : false
  }
}
