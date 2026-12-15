// Foxgrove Road — service worker
// Handles incoming push notifications and click-to-open behaviour, plus
// a small offline layer:
//   - navigations: network-first, falling back to the precached /offline page
//   - /_next/static/*: cache-first (content-hashed, never change)
//   - icons/logos: stale-while-revalidate (un-hashed, may change in place)
//   - everything else (API, server actions, Supabase): untouched
// This file lives at /public/sw.js so it has root scope.

// Bump when the caching strategy or the offline page changes; old
// caches are deleted on activate.
const CACHE_VERSION = 'v2'
const PAGES_CACHE = `fg-pages-${CACHE_VERSION}`
const STATIC_CACHE = `fg-static-${CACHE_VERSION}`
const OFFLINE_URL = '/offline'
const PRECACHE = [OFFLINE_URL, '/icon-192.png', '/icon-512.png', '/logo-foxgrove.png', '/logo-foxgrove-mark.png', '/manifest.json']

async function precache() {
  const pages = await caches.open(PAGES_CACHE)
  const statics = await caches.open(STATIC_CACHE)
  const res = await fetch(OFFLINE_URL, { cache: 'reload', credentials: 'same-origin' })
  if (res.ok) {
    await pages.put(OFFLINE_URL, res.clone())
    // Also cache the CSS/JS/fonts the offline page needs so it renders styled.
    try {
      const html = await res.text()
      const assets = Array.from(
        new Set(html.match(/\/_next\/static\/[^"'\s)]+/g) || []),
      )
      await Promise.all(
        assets.map((u) => statics.add(u).catch(() => undefined)),
      )
    } catch {
      // best effort
    }
  }
  await Promise.all(
    PRECACHE.slice(1).map((u) => statics.add(u).catch(() => undefined)),
  )
}

self.addEventListener('install', (event) => {
  // Take over immediately on first install instead of waiting for
  // existing tabs to close.
  self.skipWaiting()
  event.waitUntil(precache().catch(() => undefined))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGES_CACHE, STATIC_CACHE])
      const names = await caches.keys()
      await Promise.all(
        names
          .filter((n) => n.startsWith('fg-') && !keep.has(n))
          .map((n) => caches.delete(n)),
      )
      if (self.registration.navigationPreload) {
        try {
          await self.registration.navigationPreload.enable()
        } catch {
          // not supported
        }
      }
      // Claim all open clients (tabs) so they start using this SW right away.
      await self.clients.claim()
    })(),
  )
})

// `next dev` serves un-hashed chunk names, so never cache them locally.
const IS_LOCAL_DEV = ['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname)

function isHashedAsset(url) {
  if (IS_LOCAL_DEV) return false
  return url.pathname.startsWith('/_next/static/')
}

function isIconAsset(url) {
  if (IS_LOCAL_DEV) return false
  return /^\/(icon-[\w-]+|apple-touch-icon|logo-[\w-]+|favicon)\.(png|ico|svg|webp)$/.test(url.pathname)
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  // Page navigations: network-first, offline fallback.
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const preloaded = await event.preloadResponse
          if (preloaded) return preloaded
          return await fetch(req)
        } catch {
          const cache = await caches.open(PAGES_CACHE)
          const offline = await cache.match(OFFLINE_URL)
          return (
            offline ||
            new Response('<h1>You are offline</h1>', {
              status: 503,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            })
          )
        }
      })(),
    )
    return
  }

  // Un-hashed icons/logos: stale-while-revalidate — serve the cached copy
  // straight away but refresh it in the background so a replaced logo
  // shows up on the next load instead of being pinned forever.
  if (isIconAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE)
        const hit = await cache.match(req)
        const refresh = fetch(req)
          .then((res) => {
            if (res.ok && res.type === 'basic') return cache.put(req, res.clone()).then(() => res)
            return res
          })
        if (hit) {
          event.waitUntil(refresh.catch(() => {}))
          return hit
        }
        return refresh
      })(),
    )
    return
  }

  // Hashed build assets: cache-first (the URL changes when content does).
  if (isHashedAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE)
        const hit = await cache.match(req)
        if (hit) return hit
        const res = await fetch(req)
        if (res.ok && res.type === 'basic') cache.put(req, res.clone())
        return res
      })(),
    )
  }
  // Everything else falls through to the network untouched.
})

self.addEventListener('push', (event) => {
  // Server sends a JSON payload like:
  //   { title: "New task", body: "Clean the garden table", url: "/housekeeping" }
  let payload = { title: 'Foxgrove', body: '', url: '/' }
  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() }
    } catch {
      payload = { ...payload, body: event.data.text() }
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || 'Foxgrove', {
      body: payload.body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: payload.url || '/' },
      // Allow the OS to silence repeats / dedupe by tag if we set one
      tag: payload.tag || undefined,
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = (event.notification.data && event.notification.data.url) || '/'

  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })
      // Try to focus an existing window and navigate it
      for (const client of allClients) {
        try {
          if (client.url.includes(self.location.origin)) {
            await client.focus()
            if ('navigate' in client) {
              return client.navigate(targetUrl)
            }
            return
          }
        } catch {
          // ignore unfocusable clients
        }
      }
      // Otherwise open a fresh window
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }
    })(),
  )
})
