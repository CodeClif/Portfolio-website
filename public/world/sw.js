// Keeps the world on the phone, so later visits open fast and work offline.
// VERSION changes with every build, and the old copy is thrown away.
const VERSION = 'clif-world-97f7807a24';
const home = new URL(self.registration.scope);
const mine = (url) => url.startsWith(home.href);

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('clif-world-') && name !== VERSION) await caches.delete(name);
  await self.clients.claim();
})()));

// after the world has loaded, the page lists what it used, to be saved
self.addEventListener('message', (event) => {
  if (!Array.isArray(event.data?.keep)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    for (const url of event.data.keep.filter(mine)) {
      if (!(await cache.match(url))) await cache.add(url).catch(() => {});
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !mine(request.url) || request.headers.has('range')) return;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    // the page itself: newest first, saved copy when there is no signal
    if (request.mode === 'navigate') {
      const page = new URL(request.url);
      const key = page.origin + page.pathname;
      try {
        const fresh = await fetch(request);
        if (fresh.ok) await cache.put(key, fresh.clone());
        return fresh;
      } catch (error) {
        const saved = await cache.match(key);
        if (saved) return saved;
        throw error;
      }
    }
    const saved = await cache.match(request, { ignoreVary: true });
    if (saved) return saved;
    const response = await fetch(request);
    if (response.status === 200) await cache.put(request, response.clone());
    return response;
  })());
});
