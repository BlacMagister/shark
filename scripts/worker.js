// scripts/offline.mjs supplies the asset list and release ID at build time.
// Scope the cache to this project. GitHub Pages can host other apps at the same origin.
const root = self.registration.scope
const prefix = 'niskala:' + root + ':'
const compat = new URL(self.location.href).searchParams.has('compat')
const store = prefix + release + (compat ? ':compat' : '')
const selected = assets.filter(([path]) =>
  compat
    ? !/^\.\/(models\/|sea\/refraction|assets\/(three-core|reef-engine|ocean)-)/.test(path)
    : !/^\.\/(poses\/|assets\/compat-)/.test(path),
)
const allowed = new Map(selected.map(([file, hash]) => [new URL(file, root).href, hash]))

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(store)
      const requests = Array.from(
        allowed,
        ([url, integrity]) => new Request(url, { integrity, cache: 'no-cache' }),
      )
      await cache.addAll(requests)
    })(),
  )
})

// The default worker lifecycle leaves the old build intact until its last tab closes.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.filter((k) => k.startsWith(prefix) && k !== store).map((k) => caches.delete(k)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || req.headers.has('range')) return
  const url = new URL(req.url)
  if (req.mode === 'navigate') {
    url.search = ''
    url.hash = ''
    if (url.href === root + 'index.html') url.href = root
  }
  if (!allowed.has(url.href)) return
  event.respondWith(
    (async () => {
      try {
        const cache = await caches.open(store)
        const saved = await cache.match(url.href)
        if (saved) return saved
      } catch {
        /* WebKit can evict storage under memory pressure. */
      }
      return fetch(req)
    })(),
  )
})
