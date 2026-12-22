'use client'

import { useId, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Dialog, useConfirm, useToast } from '@/components/ui'

type Result = { ok?: true; error?: string; id?: string }

/** Dialog + form + save/delete plumbing shared by every gatherings editor. */
export function FormDialog({
  title,
  save,
  remove,
  onClose,
  onSaved,
  saved = 'Saved',
  size,
  children,
}: {
  title: string
  save: (fd: FormData) => Promise<Result>
  remove?: { label: string; body?: string; run: () => Promise<Result> }
  onClose: () => void
  onSaved?: (r: Result) => void
  saved?: string
  size?: 'sm' | 'md' | 'lg'
  children: ReactNode
}) {
  const formRef = useRef<HTMLFormElement>(null)
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(job: () => Promise<Result>, message: string, notify = true) {
    setBusy(true)
    setError(null)
    let r: Result
    try {
      r = await job()
    } catch {
      r = { error: 'That didn’t save. Check your connection and try again.' }
    }
    setBusy(false)
    if (r.error) return setError(r.error)
    toast.success(message)
    onClose()
    if (notify) onSaved?.(r)
    router.refresh()
  }

  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!busy}
      title={title}
      size={size}
      footer={
        <>
          {remove && (
            <Button
              variant="subtle"
              disabled={busy}
              style={{ marginRight: 'auto', color: 'var(--color-red)' }}
              onClick={async () => {
                if (await confirm({ title: remove.label, body: remove.body, confirmLabel: 'Delete', tone: 'danger' })) run(remove.run, 'Deleted', false)
              }}
            >
              Delete
            </Button>
          )}
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => formRef.current?.requestSubmit()} loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form
        ref={formRef}
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          run(() => save(fd), saved)
        }}
      >
        {error && (
          <div className="fg-msg-error" role="alert">
            {error}
          </div>
        )}
        {children}
      </form>
    </Dialog>
  )
}

export function Field({
  label,
  help,
  children,
}: {
  label: string
  help?: string
  children: (props: { id: string; 'aria-describedby'?: string; className: string }) => ReactNode
}) {
  const id = useId()
  return (
    <div>
      <label className="fg-label" htmlFor={id}>
        {label}
      </label>
      {children({ id, 'aria-describedby': help ? `${id}-h` : undefined, className: 'fg-input' })}
      {help && (
        <p id={`${id}-h`} className="text-xs mt-1" style={{ color: 'var(--color-muted)' }}>
          {help}
        </p>
      )}
    </div>
  )
}

export function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm" style={{ minHeight: 40, cursor: 'pointer' }}>
      <input type="checkbox" name={name} defaultChecked={defaultChecked} style={{ width: 18, height: 18 }} />
      {label}
    </label>
  )
}
