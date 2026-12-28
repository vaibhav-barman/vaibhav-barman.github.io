// An earlier version of this site worked offline. This clears what it stored, then removes itself.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('portfolio-')) await caches.delete(k)
  await self.registration.unregister()
})()))
