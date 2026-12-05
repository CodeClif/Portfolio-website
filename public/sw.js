// Keeps a copy of what a visitor has seen, so it opens at once next time, even
// on a weak or dead connection. A saved page is shown first and refreshed in the
// background, so an update appears on the following visit.
const PAGES = 'clif-pages-v1';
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

async function refresh(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
    await savePage(url, response.clone()).catch(() => {});
  }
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

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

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
    const fresh = refresh(page);
    event.waitUntil(fresh.catch(() => {}));
    event.respondWith(caches.match(page).then((saved) => saved || fresh));
  } else if (url.pathname.endsWith('/notes-index.json')) {
    // the search text: saved copy first, refreshed behind it
    const fresh = fetch(request, { cache: 'no-cache' }).then(async (response) => {
      if (response.ok) await (await caches.open(PAGES)).put(request, response.clone());
      return response;
    });
    event.waitUntil(fresh.catch(() => {}));
    event.respondWith(caches.match(request).then((saved) => saved || fresh));
  } else if (/\/(battle|drive)\/[^/]+\.glb$/.test(url.pathname)) {
    // the 3D models: download once, then keep
    event.respondWith(file(request));
  } else if (url.pathname.includes('/_astro/') && !url.pathname.endsWith('.m4a')) {
    event.respondWith(file(request));
  }
});
