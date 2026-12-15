'use client'

import type { MouseEvent } from 'react'
import { SubmitButton, useConfirm, type ButtonAsButtonProps, type ConfirmOptions } from '@/components/ui'

/**
 * Submit button for server-action forms that asks first (via the shared
 * confirm dialog) before the form submits. Usable from server components.
 *
 *   <form action={deleteThing}>
 *     <ConfirmSubmitButton confirm={{ title: 'Delete this?', tone: 'danger', confirmLabel: 'Delete' }}
 *       variant="danger">Delete</ConfirmSubmitButton>
 *   </form>
 */
export default function ConfirmSubmitButton({
  confirm: options,
  onClick,
  ...props
}: Omit<ButtonAsButtonProps, 'type'> & { confirm: ConfirmOptions }) {
  const confirm = useConfirm()
  return (
    <SubmitButton
      {...props}
      onClick={async (e: MouseEvent<HTMLButtonElement>) => {
        onClick?.(e)
        e.preventDefault()
        const button = e.currentTarget
        const form = button.form
        if (!form) return
        if (await confirm(options)) form.requestSubmit(button)
      }}
    />
  )
}
