'use client'

import { useFormStatus } from 'react-dom'
import { Button, type ButtonAsButtonProps } from './Button'

/**
 * Submit button for server-action forms: shows the spinner while the
 * enclosing <form> is pending. Must be rendered inside the <form>.
 *
 *   <form action={save}><SubmitButton>Save</SubmitButton></form>
 */
export function SubmitButton({ loading, disabled, ...props }: Omit<ButtonAsButtonProps, 'type'>) {
  const { pending } = useFormStatus()
  return <Button {...props} type="submit" loading={loading || pending} disabled={disabled} />
}
