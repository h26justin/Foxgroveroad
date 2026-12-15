'use client'

import { CircleCheck, CircleAlert, Info, X } from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Icon } from './Icon'

export type ToastTone = 'success' | 'error' | 'info'

export type ToastOptions = {
  message: ReactNode
  tone?: ToastTone
  /** Optional action button, e.g. { label: 'Undo', onClick: undo }. */
  action?: { label: string; onClick: () => void }
  /** Shorthand for action = { label: 'Undo', onClick: onUndo }. */
  onUndo?: () => void
  /** Auto-dismiss after ms. Default 5000 (8000 with an action or for errors). 0 = sticky. */
  duration?: number
  /** Fires when the toast leaves (timer, close button or action). */
  onDismiss?: () => void
}

export type ToastApi = {
  /** Show a toast; returns its id. */
  show: (opts: ToastOptions | string) => string
  success: (message: ReactNode, opts?: Omit<ToastOptions, 'message' | 'tone'>) => string
  error: (message: ReactNode, opts?: Omit<ToastOptions, 'message' | 'tone'>) => string
  info: (message: ReactNode, opts?: Omit<ToastOptions, 'message' | 'tone'>) => string
  dismiss: (id: string) => void
}

type ToastItem = ToastOptions & { id: string; tone: ToastTone }

const MAX_VISIBLE = 3

const ToastContext = createContext<ToastApi | null>(null)

let counter = 0

/**
 * Mount once near the root of the authed shell (app/(app)/layout.tsx).
 * Renders a polite live region at the bottom of the screen, above the
 * mobile bottom nav and the iOS home indicator.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const itemsRef = useRef(items)
  useEffect(() => {
    itemsRef.current = items
  }, [items])

  const dismiss = useCallback((id: string) => {
    const item = itemsRef.current.find((t) => t.id === id)
    setItems((list) => list.filter((t) => t.id !== id))
    item?.onDismiss?.()
  }, [])

  const show = useCallback((input: ToastOptions | string) => {
    const opts: ToastOptions = typeof input === 'string' ? { message: input } : input
    const id = `t${++counter}`
    const action = opts.action ?? (opts.onUndo ? { label: 'Undo', onClick: opts.onUndo } : undefined)
    const item: ToastItem = { ...opts, action, id, tone: opts.tone ?? 'info' }
    setItems((list) => {
      const next = [...list, item]
      // Oldest toasts drop off when the stack is full.
      return next.length > MAX_VISIBLE ? next.slice(next.length - MAX_VISIBLE) : next
    })
    return id
  }, [])

  const api = useMemo<ToastApi>(
    () => ({
      show,
      dismiss,
      success: (message, opts) => show({ ...opts, message, tone: 'success' }),
      error: (message, opts) => show({ ...opts, message, tone: 'error' }),
      info: (message, opts) => show({ ...opts, message, tone: 'info' }),
    }),
    [show, dismiss],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="fg-toast-region" role="region" aria-label="Notifications">
        {/* Two live regions so errors interrupt and the rest wait politely. */}
        <div aria-live="polite" aria-relevant="additions" style={{ display: 'contents' }}>
          {items
            .filter((t) => t.tone !== 'error')
            .map((t) => (
              <ToastCard key={t.id} item={t} onDismiss={dismiss} />
            ))}
        </div>
        <div aria-live="assertive" aria-relevant="additions" style={{ display: 'contents' }}>
          {items
            .filter((t) => t.tone === 'error')
            .map((t) => (
              <ToastCard key={t.id} item={t} onDismiss={dismiss} />
            ))}
        </div>
      </div>
    </ToastContext.Provider>
  )
}

const TONE_ICON = { success: CircleCheck, error: CircleAlert, info: Info } as const

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const [paused, setPaused] = useState(false)
  const duration =
    item.duration ?? (item.action || item.tone === 'error' ? 8000 : 5000)

  useEffect(() => {
    if (duration <= 0 || paused) return
    const t = setTimeout(() => onDismiss(item.id), duration)
    return () => clearTimeout(t)
  }, [duration, paused, item.id, onDismiss])

  return (
    <div
      className={`fg-toast fg-toast--${item.tone}`}
      role={item.tone === 'error' ? 'alert' : 'status'}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon icon={TONE_ICON[item.tone]} size={18} className="fg-toast-icon" />
      <span className="fg-toast-message">{item.message}</span>
      {item.action && (
        <button
          type="button"
          className="fg-toast-undo"
          onClick={() => {
            item.action!.onClick()
            onDismiss(item.id)
          }}
        >
          {item.action.label}
        </button>
      )}
      <button
        type="button"
        className="fg-toast-close"
        aria-label="Dismiss notification"
        onClick={() => onDismiss(item.id)}
      >
        <Icon icon={X} size={16} />
      </button>
    </div>
  )
}

const noop = () => ''
const fallbackApi: ToastApi = {
  show: noop,
  success: noop,
  error: noop,
  info: noop,
  dismiss: () => {},
}

/**
 * const toast = useToast()
 * toast.success('Task completed', { onUndo: () => restore(id) })
 * toast.error('Could not save — check your connection')
 *
 * Outside a ToastProvider this returns a no-op API (and warns in dev).
 */
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('useToast() called outside <ToastProvider>; toasts are disabled.')
    }
    return fallbackApi
  }
  return ctx
}
