/* SAARTHI versioned offline app-shell Service Worker.
 * Security invariants:
 * - Caches ONLY same-origin static app-shell assets (never /api/* responses, tokens, cookies, or student data).
 * - Cleans obsolete saarthi-shell-* caches without touching localStorage student learning data.
 */
const CACHE_NAME = 'saarthi-shell-v1'
const SHELL_URLS = ['/', '/index.html', '/manifest.webmanifest', '/theme-init.js']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k.startsWith('saarthi-shell-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  // NEVER cache authenticated or dynamic API responses in shared Cache Storage.
  if (url.pathname.startsWith('/api/')) return

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE_NAME).then((c) => c.put('/index.html', copy)).catch(() => {})
          }
          return res
        })
        .catch(() => caches.match('/index.html').then((m) => m || new Response('Offline — please reconnect to load SAARTHI.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } }))),
    )
    return
  }

  // Static assets: cache-first with network fallback and background population.
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached
      return fetch(req).then((res) => {
        if (res.ok && (url.pathname.startsWith('/assets/') || /\.(?:js|css|woff2?|svg|png)$/.test(url.pathname))) {
          const copy = res.clone()
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {})
        }
        return res
      })
    }),
  )
})
