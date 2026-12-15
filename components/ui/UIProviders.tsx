'use client'

import type { ReactNode } from 'react'
import { ConfirmProvider } from './Confirm'
import { ToastProvider } from './Toast'

/** Toasts + confirm dialogs. Mounted once in app/(app)/layout.tsx. */
export function UIProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <ConfirmProvider>{children}</ConfirmProvider>
    </ToastProvider>
  )
}
