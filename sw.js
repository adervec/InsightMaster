/* InsightHunter service worker — offline-first app shell (same strategy as GymTracker315):
   network-first for the document, cache-first for static assets. */
const BUILD = '12';
const CACHE = 'ih-cache-' + BUILD;
const SHELL = ['./', './insight-hunter.html', './content-pack.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-512-maskable.png', './apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ih-cache-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/whatsnew.json')) return; // always fresh from the network, or what's-new never changes
  if (url.pathname.endsWith('/content-pack.js')) { // a pack imported in Settings wins over the file beside the app
    e.respondWith(caches.open('ih-pack-v1').then((c) => c.match('imported-pack.js'))
      .then((hit) => hit || caches.match(req).then((h) => h || fetch(req))).catch(() => fetch(req)));
    return;
  }
  if (url.pathname.includes('/locales/')) { // translations: fresh when online, the last copy when offline
    e.respondWith(fetch(req).then((res) => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); } return res; })
      .catch(() => caches.match(req).then((hit) => hit || new Response('{}', { headers: { 'Content-Type': 'application/json' } }))));
    return;
  }

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./', copy)).catch(() => {}); return res; })
        .catch(() => caches.match('./').then((h) => h || caches.match(req)))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    }))
  );
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });
