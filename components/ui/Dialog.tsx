'use client'

import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { Button } from './Button'
import { Icon } from './Icon'

export type DialogProps = {
  open: boolean
  /** Called on Escape, backdrop click and the close button (when dismissible). */
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  /** Action row pinned to the bottom (e.g. Cancel / Save buttons). */
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  /** Escape / backdrop / X close the dialog. Default true. */
  dismissible?: boolean
  /** Hide the X button (Escape + backdrop still work if dismissible). */
  hideClose?: boolean
  /** Element to focus on open. Defaults to the first focusable in the body. */
  initialFocusRef?: RefObject<HTMLElement | null>
  /** Presentation on phones (<768px). Default 'sheet' (slides up from the bottom). */
  mobile?: 'sheet' | 'center'
  className?: string
}

/**
 * Accessible modal built on native <dialog>.showModal(): focus is
 * trapped by the browser, the rest of the page is inert, Escape works,
 * focus returns to the opener on close. On phones it presents as a
 * bottom sheet by default.
 *
 *   <Dialog open={open} onClose={() => setOpen(false)} title="Report an issue"
 *     footer={<><Button variant="ghost" onClick={close}>Cancel</Button><Button>Save</Button></>}>
 *     …form fields…
 *   </Dialog>
 */
export function Dialog(props: DialogProps) {
  return <ModalBase {...props} presentation={props.mobile === 'center' ? 'center' : 'mobile-sheet'} />
}

export type SheetProps = Omit<DialogProps, 'mobile'> & {
  /** 'always' = bottom sheet on every screen size; 'mobile' = centred dialog from 768px up. Default 'mobile'. */
  bottom?: 'always' | 'mobile'
}

/** Bottom sheet (e.g. action menus, the mobile "More" nav). Same API as Dialog. */
export function Sheet({ bottom = 'mobile', ...props }: SheetProps) {
  return <ModalBase {...props} presentation={bottom === 'always' ? 'sheet' : 'sheet-adaptive'} />
}

function ModalBase({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  dismissible = true,
  hideClose = false,
  initialFocusRef,
  className,
  presentation,
}: DialogProps & { presentation: 'center' | 'mobile-sheet' | 'sheet' | 'sheet-adaptive' }) {
  const ref = useRef<HTMLDialogElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const onCloseRef = useRef(onClose)
  const pressStartedOnBackdrop = useRef(false)
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  // Open / close the native dialog in step with the `open` prop.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) {
      returnFocusRef.current = document.activeElement as HTMLElement | null
      el.showModal()
      const target =
        initialFocusRef?.current ??
        bodyRef.current?.querySelector<HTMLElement>(
          'input:not([type=hidden]):not([disabled]), select, textarea, [autofocus]',
        )
      if (target) target.focus()
      else el.focus()
    } else if (!open && el.open) {
      el.close()
    }
  }, [open, initialFocusRef])

  // Return focus to the opener whenever the dialog closes.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const handleClose = () => {
      const back = returnFocusRef.current
      returnFocusRef.current = null
      if (back && typeof back.focus === 'function' && document.contains(back)) back.focus()
    }
    el.addEventListener('close', handleClose)
    return () => el.removeEventListener('close', handleClose)
  }, [])

  // Make sure the modal is closed if the component unmounts while open.
  useEffect(() => {
    const el = ref.current
    return () => {
      if (el?.open) el.close()
    }
  }, [])

  const requestClose = () => {
    if (dismissible) onCloseRef.current()
  }

  const cls = [
    'fg-dialog',
    `fg-dialog--${size}`,
    presentation === 'mobile-sheet' && 'fg-dialog--mobile-sheet',
    (presentation === 'sheet' || presentation === 'sheet-adaptive') && 'fg-dialog--sheet',
    presentation === 'sheet-adaptive' && 'fg-dialog--sheet-adaptive',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <dialog
      ref={ref}
      className={cls}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      tabIndex={-1}
      onCancel={(e) => {
        // Escape: let the parent own the open state.
        e.preventDefault()
        requestClose()
      }}
      onPointerDown={(e) => {
        pressStartedOnBackdrop.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        // Clicks on the ::backdrop land on the <dialog> element itself.
        // Ignore drags that started inside the panel (e.g. text selection).
        if (e.target === e.currentTarget && pressStartedOnBackdrop.current) requestClose()
        pressStartedOnBackdrop.current = false
      }}
    >
      {open && (
        <div className="fg-dialog-panel">
          <div className="fg-dialog-grabber" aria-hidden="true" />
          <div className="fg-dialog-header">
            <div className="fg-dialog-titles">
              <h2 id={titleId} className="fg-dialog-title">
                {title}
              </h2>
              {description && (
                <div id={descId} className="fg-dialog-description">
                  {description}
                </div>
              )}
            </div>
            {!hideClose && dismissible && (
              <Button
                variant="subtle"
                size="md"
                iconOnly
                aria-label="Close"
                className="fg-dialog-close"
                onClick={requestClose}
              >
                <Icon icon={X} />
              </Button>
            )}
          </div>
          {children !== undefined && (
            <div ref={bodyRef} className="fg-dialog-body">
              {children}
            </div>
          )}
          {footer && <div className="fg-dialog-footer">{footer}</div>}
        </div>
      )}
    </dialog>
  )
}
