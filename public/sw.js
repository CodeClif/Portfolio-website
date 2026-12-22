// Keeps a copy of what a visitor has seen, so it still opens on a weak or dead
// connection. The newest page is shown when the network answers quickly; if it
// does not, the saved copy is shown and refreshed in the background.
const PAGES = 'clif-pages-v2';
const PATIENCE = 2500; // how long to wait for the network before using the saved page
const FILES = 'clif-files-v1';
const MAX_FILES = 60;
const home = new URL(self.registration.scope);

// A page is only saved once its scripts are, so a saved page never points at
// files that a newer build has removed.
async function savePage(url, response) {
  const copy = response.clone();
  const html = await response.text();
  const files = await caches.open(FILES);
  const scripts = [...html.matchAll(/<script[^>]+src="([^"]*\/_astro\/[^"]+)"/g)].map((m) => new URL(m[1], url).href);
  await Promise.all(scripts.map(async (src) => { if (!(await files.match(src))) await files.add(src); }));
  await (await caches.open(PAGES)).put(url, copy);
}

// the page as soon as it arrives, and separately the moment it has been saved
function load(url) {
  let saving;
  const response = fetch(url, { cache: 'no-cache' }).then((arrived) => {
    if (arrived.ok && arrived.headers.get('content-type')?.includes('text/html')) {
      saving = savePage(url, arrived.clone()).catch(() => {});
    }
    return arrived;
  });
  return { response, done: response.then(() => saving) };
}

async function refresh(url) {
  const { response, done } = load(url);
  await done;
  return response;
}

async function file(request) {
  const files = await caches.open(FILES);
  const saved = await files.match(request, { ignoreVary: true });
  if (saved) return saved;
  const response = await fetch(request);
  if (response.status === 200) {
    await files.put(request, response.clone());
    const keys = await files.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_FILES)).map((key) => files.delete(key)));
  }
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil(refresh(home.href).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => event.waitUntil((async () => {
  await caches.delete('clif-pages-v1'); // pages saved the old way could stay out of date
  await self.clients.claim();
})()));

// a page that plays offline hands over everything it loaded, and hears back when it is all saved
async function keep(urls, page) {
  for (const url of urls) if (url.startsWith(home.href)) await file(new Request(url));
  await refresh(page).catch(async (error) => { if (!(await caches.match(page))) throw error; });
}

// the page asks for a link to be fetched as a finger lands on it
self.addEventListener('message', (event) => {
  if (event.data?.keep && event.data.page?.startsWith(home.href)) {
    const port = event.ports[0];
    event.waitUntil(keep(event.data.keep, event.data.page).then(() => port?.postMessage(true), () => port?.postMessage(false)));
    return;
  }
  const url = event.data?.prefetch;
  if (url?.startsWith(home.href)) event.waitUntil(caches.match(url).then((saved) => saved || refresh(url)).catch(() => {}));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // audio is streamed in pieces, and other sites look after themselves
  if (request.method !== 'GET' || url.origin !== home.origin || !url.pathname.startsWith(home.pathname) || request.headers.has('range')) return;
  // the 3D world keeps its own copy; an old saved page there would point at files that are gone
  if (url.pathname.startsWith(`${home.pathname}world/`)) return;

  if (request.mode === 'navigate') {
    const page = url.origin + url.pathname;
    const { response, done } = load(page);
    event.waitUntil(done.catch(() => {}));
    event.respondWith((async () => {
      const saved = await caches.match(page);
      if (!saved) return response;
      const newest = response.then((arrived) => (arrived.ok ? arrived : saved), () => saved);
      return Promise.race([newest, new Promise((resolve) => setTimeout(resolve, PATIENCE, saved))]);
    })());
  } else if (url.pathname.endsWith('/notes-index.json')) {
    // the search text: saved copy first, refreshed behind it
    const fresh = fetch(request, { cache: 'no-cache' }).then(async (response) => {
      if (response.ok) await (await caches.open(PAGES)).put(request, response.clone());
      return response;
    });
    event.waitUntil(fresh.catch(() => {}));
    event.respondWith(caches.match(request).then((saved) => saved || fresh));
  } else if (/\/battle\/[^/]+\.webp$/.test(url.pathname)) {
    // the fighters' picture: download once, then keep
    event.respondWith(file(request));
  } else if (url.pathname.startsWith(`${home.pathname}race/`) && !url.pathname.includes('/assets/')) {
    // Redline: newest code first, the saved copy when the network is slow or gone. Its art keeps its own store.
    const fresh = fetch(request).then(async (response) => {
      if (response.ok) await (await caches.open(FILES)).put(request, response.clone());
      return response;
    });
    event.waitUntil(fresh.catch(() => {}));
    event.respondWith((async () => {
      const saved = await caches.match(request);
      if (!saved) return fresh;
      return Promise.race([fresh.catch(() => saved), new Promise((resolve) => setTimeout(resolve, 6000, saved))]);
    })());
  } else if (url.pathname.includes('/_astro/') && !url.pathname.endsWith('.m4a')) {
    event.respondWith(file(request));
  }
});
