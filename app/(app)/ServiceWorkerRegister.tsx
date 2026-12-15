'use client'

import { useEffect } from 'react'

/**
 * Registers /sw.js for every signed-in user (production only) so the
 * offline fallback and asset cache work even if they never turn on
 * push notifications. Same URL + scope as the push settings page, so
 * this is idempotent and doesn't disturb existing push subscriptions.
 */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (!('serviceWorker' in navigator)) return
    const register = () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined)
    }
    if (document.readyState === 'complete') register()
    else {
      window.addEventListener('load', register, { once: true })
      return () => window.removeEventListener('load', register)
    }
  }, [])
  return null
}
