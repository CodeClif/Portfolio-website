// Keeps a copy of what a visitor has seen, so it still opens on a weak or dead
// connection. The newest page is shown when the network answers quickly; if it
// does not, the saved copy is shown and refreshed in the background.
const PAGES = 'clif-pages-v2';
const PATIENCE = 2500; // how long to wait for the network before using the saved page
const FILES = 'clif-files-v1';
const MAX_FILES = 60;
const home = new URL(self.registration.scope);
const READING_META = 'clif-reading-meta-v1:' + home.pathname;
const READING_PREFIX = 'clif-reading-v1:' + home.pathname + ':';
const pointer = new URL('__reading_snapshot__', home).href;
const MAX_READING_BYTES = 5 * 1024 * 1024;
const valid = url => url.origin === home.origin && url.pathname.startsWith(home.pathname);
const pageURL = url => url.origin + url.pathname.replace(/\/index\.html$/, '/');
const isReading = url => /^(?:|projects\/(?:[^/]+\/)?|posts\/[^/]+\/|(?:experiments|research|diary|ai|systems|markets|philosophy|notes|fun|about|cv)\/)$/u.test(url.pathname.slice(home.pathname.length));
async function readingState() {
  const saved = await (await caches.open(READING_META)).match(pointer);
  if (!saved) return null;
  const state = await saved.json();
  if (!state.name.startsWith(READING_PREFIX) || !(await caches.has(state.name))) return null;
  return state;
}
async function readingMatch(url) {
  const state = await readingState();
  return state ? (await caches.open(state.name)).match(url) : undefined;
}
async function readingStatus() {
  const state = await readingState();
  if (!state) return null;
  const cache = await caches.open(state.name);
  if ((await cache.keys()).length !== state.count) return null;
  return {savedAt:state.savedAt, pages:state.pages, bytes:state.bytes};
}
const pageStamp = page => new URL('__reading_visit__?path=' + encodeURIComponent(new URL(page).pathname), home).href;
async function savedVisit(page) {
  if (typeof page !== 'string' || !page.startsWith(home.href) || !isReading(new URL(page))) return null;
  const cache = await caches.open(PAGES);
  if (!(await cache.match(page))) return null;
  const stamp = await cache.match(pageStamp(page));
  return stamp ? Number(await stamp.text()) : null;
}
let download;
async function saveReading(force = true) {
  const response = await fetch(new URL('offline-reading.json', home), {cache:'no-store', credentials:'same-origin'});
  if (!response.ok || response.redirected) throw Error('Manifest unavailable');
  const manifest = await response.json();
  if (manifest.base !== home.pathname || !/^[a-f0-9]{64}$/.test(manifest.version) || !Array.isArray(manifest.files) || !manifest.files.length || manifest.files.length > 250 || !Number.isSafeInteger(manifest.pages) || manifest.pages < 1) throw Error('Invalid manifest');
  const urls = manifest.files.map(entry => {
    if (typeof entry.path !== 'string' || !Number.isSafeInteger(entry.bytes) || entry.bytes < 0 || !/^[a-f0-9]{64}$/.test(entry.sha256)) throw Error('Invalid entry');
    const url = new URL(entry.path, home);
    if (!valid(url) || url.search || url.hash || !((isReading(url) && url.pathname.endsWith('/')) || /^_astro\/[\w.-]+\.(?:js|css|woff2?|png|webp|jpe?g|svg|avif)$/.test(entry.path) || ['notes-index.json','downloads/clifford-james-cv.pdf'].includes(entry.path))) throw Error('Invalid reading path');
    return {url:url.href, entry};
  });
  const total = manifest.files.reduce((n, entry) => n + entry.bytes, 0);
  if (total !== manifest.bytes || total > MAX_READING_BYTES || new Set(urls.map(x=>x.url)).size !== urls.length || !urls.some(x=>x.url===home.href)) throw Error('Invalid budget');
  const previous = await readingState();
  if (!force && previous && (previous.version === manifest.version || previous.name.startsWith(READING_PREFIX + manifest.version + ':'))) {
    const state = await readingStatus();
    if (state) return state;
  }
  // Stage a separate, verified snapshot. A failed update never deletes the last good one.
  const name = READING_PREFIX + manifest.version + ':' + crypto.randomUUID();
  const cache = await caches.open(name);
  try {
    for (const {url, entry} of urls) {
      const fetched = await fetch(url, {cache:'no-store', credentials:'same-origin'});
      if (!fetched.ok || fetched.redirected || fetched.status !== 200 || (entry.path.endsWith('/') || !entry.path) && !fetched.headers.get('content-type')?.includes('text/html')) throw Error('Incomplete download');
      const bytes = await fetched.clone().arrayBuffer();
      const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
      if (bytes.byteLength !== entry.bytes || digest !== entry.sha256) throw Error('Build changed; retry');
      await cache.put(url, fetched);
    }
    const state = {name, version:manifest.version, count:urls.length, savedAt:Date.now(), pages:manifest.pages, bytes:total};
    await (await caches.open(READING_META)).put(pointer, new Response(JSON.stringify(state), {headers:{'content-type':'application/json'}}));
    // Only clean up snapshots from this exact scope after committing the new one.
  } catch (error) { await caches.delete(name); throw error; }
  for (const key of await caches.keys()) if (key.startsWith(READING_PREFIX) && key !== name) await caches.delete(key).catch(()=>{});
  return await readingStatus();
}
const autoAttempt = new URL('__reading_auto_attempt__',home).href;
async function automaticReading() {
  const meta = await caches.open(READING_META);
  const saved = await readingStatus();
  const last = await meta.match(autoAttempt);
  const timestamp = last ? Number(await last.text()) : 0;
  // One background check per hour with a good snapshot; retry a missing
  // snapshot only once per ten minutes to avoid repeated mobile downloads.
  if (timestamp && Date.now() - timestamp < (saved ? 60 : 10)*60*1000) return saved;
  await meta.put(autoAttempt,new Response(String(Date.now())));
  return saveReading(false);
}
async function savedReadingResponse(response) {
  // navigator.onLine can stay true when a gateway or mobile connection is down.
  // Mark only the served copy, not the stored HTML, so the UI can tell the truth.
  if (!response.headers.get('content-type')?.includes('text/html')) return response;
  const html = (await response.text()).replace(/<html(?=[\s>])/i,'<html data-clif-saved-response');
  const headers = new Headers(response.headers);
  for (const key of ['content-length','content-encoding','transfer-encoding','etag']) headers.delete(key);
  return new Response(html,{status:response.status,headers});
}
function offlineFallback() {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Clif Code · Offline</title><style>html{color-scheme:light dark;font:16px/1.6 system-ui}body{max-width:33em;margin:12vh auto;padding:0 20px}a{color:inherit}</style><main><p>CLIF CODE / OFFLINE</p><h1>This page isn’t saved yet.</h1><p>Reconnect to open it, or return to your saved reading.</p><p><a href="${home.pathname}">Home</a> · <a href="${home.pathname}notes/">Notes</a> · <a href="${home.pathname}cv/">CV</a></p><button onclick="location.reload()">Try again</button></main></html>`, {status:503,headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store'}});
}

// A page is only saved once its scripts are, so a saved page never points at
// files that a newer build has removed.
async function savePage(url, response) {
  const copy = response.clone();
  const html = await response.text();
  const files = await caches.open(FILES);
  const scripts = [...html.matchAll(/<(?:script|img)[^>]+src="([^"]*\/_astro\/[^"]+)"/g)].map((m) => new URL(m[1], url)).filter(valid).map(asset => asset.href);
  await Promise.all(scripts.map(async (src) => { if (!(await files.match(src))) await files.add(src); }));
  const pages = await caches.open(PAGES);
  await pages.put(url, copy);
  if (isReading(new URL(url))) await pages.put(pageStamp(url), new Response(String(Date.now())));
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
  const saved = await files.match(request, { ignoreVary: true }) || await readingMatch(request.url);
  if (saved) return saved;
  const response = await fetch(request).catch(async error => { const copy = await readingMatch(request.url); if (copy) return copy; throw error; });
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
  for (const url of urls) { if (!url.startsWith(home.href) || !(await file(new Request(url))).ok) throw Error('Asset unavailable'); }
  const existing = await readingMatch(page);
  if (existing) return;
  const fresh = await refresh(page).catch(async (error) => { if (!(await (await caches.open(PAGES)).match(page))) throw error; });
  if (fresh && !fresh.ok) throw Error('Page unavailable');
  if (!(await (await caches.open(PAGES)).match(page))) throw Error('Page not saved');
}

// the page asks for a link to be fetched as a finger lands on it
self.addEventListener('message', (event) => {
  if (['status','save','auto'].includes(event.data?.reading)) {
    const port = event.ports[0];
    if (!port) return;
    if (event.data.reading !== 'status' && !download) download = (event.data.reading === 'auto' ? automaticReading() : saveReading()).finally(() => {download = null;});
    event.waitUntil((event.data.reading === 'status' ? readingStatus() : download).then(state => savedVisit(event.data.page).then(pageSavedAt => port.postMessage({ok:true,state,pageSavedAt})), () => port.postMessage({ok:false})));
    return;
  }
  if (event.data?.keep && event.data.page?.startsWith(home.href)) {
    const port = event.ports[0];
    event.waitUntil(keep(event.data.keep, event.data.page).then(() => port?.postMessage(true), () => port?.postMessage(false)));
    return;
  }
  const url = event.data?.prefetch;
  if (url?.startsWith(home.href)) event.waitUntil((async()=>{
    const saved = await (await caches.open(PAGES)).match(url);
    if (!saved || (isReading(new URL(url)) && !(await savedVisit(url)))) await refresh(url);
  })().catch(() => {}));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // audio is streamed in pieces, and other sites look after themselves
  if (request.method !== 'GET' || url.origin !== home.origin || !url.pathname.startsWith(home.pathname) || request.headers.has('range')) return;
  // the 3D world keeps its own copy; an old saved page there would point at files that are gone
  if (url.pathname.startsWith(`${home.pathname}world/`)) return;

  if (request.mode === 'navigate') {
    const page = pageURL(url);
    const { response, done } = load(page);
    event.waitUntil(done.catch(() => {}));
    event.respondWith((async () => {
      const saved = await readingMatch(page) || await (await caches.open(PAGES)).match(page);
      if (!saved) return response.catch(offlineFallback);
      const fallback = () => isReading(url) ? savedReadingResponse(saved.clone()) : saved;
      const newest = response.then(arrived => arrived.ok ? arrived : fallback(), fallback);
      let timer;
      return Promise.race([newest, new Promise(resolve => {timer=setTimeout(()=>resolve(fallback()),PATIENCE);})]).finally(()=>clearTimeout(timer));
    })());
  } else if (url.pathname.endsWith('/notes-index.json')) {
    // the search text: saved copy first, refreshed behind it
    const fresh = fetch(request, { cache: 'no-cache' }).then(async (response) => {
      if (response.ok) await (await caches.open(PAGES)).put(request, response.clone());
      return response;
    });
    event.waitUntil(fresh.catch(() => {}));
    event.respondWith((async()=>{
      const saved = await readingMatch(request.url) || await (await caches.open(PAGES)).match(request);
      if (!saved) return fresh;
      return Promise.race([fresh.then(r=>r.ok?r:saved,()=>saved),new Promise(resolve=>setTimeout(resolve,PATIENCE,saved))]);
    })());
  } else if (url.pathname === home.pathname + 'downloads/clifford-james-cv.pdf') {
    event.respondWith(fetch(request).then(async response => response.ok ? response : await readingMatch(request.url) || response).catch(async error => { const saved = await readingMatch(request.url); if (saved) return saved; throw error; }));
  } else if (/\/battle\/[^/]+\.webp$/.test(url.pathname)) {
    // the fighters' picture: download once, then keep
    event.respondWith(file(request));
  } else if (url.pathname.includes('/_astro/') && !url.pathname.endsWith('.m4a')) {
    event.respondWith(file(request));
  }
});
