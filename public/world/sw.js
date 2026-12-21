// Keeps the world on the phone, so later visits open fast and work offline.
// VERSION changes with every build, and the old copy is thrown away.
const VERSION = 'clif-world-93860a87bc';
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
  const opened = caches.open(VERSION);
  if (request.mode === 'navigate') {
    const page = new URL(request.url);
    const key = page.origin + page.pathname;
    // A returning player can start from the saved copy on a slow or lost signal.
    // Keep refreshing in the background so the next visit still gets fresh HTML.
    const replies = fetch(request).then(response => ({ response, copy: response.ok ? response.clone() : null }));
    const fresh = replies.then(({ response }) => response);
    event.waitUntil(Promise.all([opened, replies]).then(([cache, { copy }]) => {
      if (copy) return cache.put(key, copy);
    }).catch(() => {}));
    event.respondWith((async () => {
      const saved = await (await opened).match(key);
      if (!saved) return fresh;
      let timer;
      try {
        const wait = new Promise(resolve => { timer = setTimeout(() => resolve(saved), 1000); });
        return await Promise.race([fresh.catch(() => saved), wait]);
      } finally {
        clearTimeout(timer);
      }
    })());
    return;
  }
  event.respondWith((async () => {
    const cache = await opened;
    const saved = await cache.match(request, { ignoreVary: true });
    if (saved) return saved;
    const response = await fetch(request);
    if (response.status === 200) await cache.put(request, response.clone());
    return response;
  })());
});
