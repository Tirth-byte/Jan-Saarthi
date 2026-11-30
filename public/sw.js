const shell = 'jan-shell-v1'

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(shell)
    const html = await fetch('/', { cache: 'reload' })
    if (!html.ok) throw new Error('App shell unavailable')
    const markup = await html.clone().text()
    const assets = Array.from(markup.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), match => match[1])
    const styles = await Promise.all(assets.filter(asset => asset.endsWith('.css')).map(async asset => {
      const response = await fetch(asset)
      return response.ok ? response.text() : ''
    }))
    const fonts = styles.flatMap(style => Array.from(style.matchAll(/url\(\s*["']?(\/assets\/[^)'"]+\.woff2)["']?\s*\)/g), match => match[1]))
    await cache.addAll([...new Set(['/mark.svg', ...assets, ...fonts])])
    await cache.put('/', html)
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('jan-shell-') && key !== shell) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api')) return
  if (request.mode === 'navigate' && url.pathname === '/') {
    event.respondWith(fetch(request).catch(() => caches.open(shell).then(cache => cache.match('/')).then(result => result || Response.error())))
  } else if (url.pathname.startsWith('/assets/') || url.pathname === '/mark.svg') {
    event.respondWith(caches.open(shell).then(async cache => {
      const existing = await cache.match(request)
      if (existing) return existing
      const result = await fetch(request)
      if (result.ok) await cache.put(request, result.clone())
      return result
    }))
  }
})
