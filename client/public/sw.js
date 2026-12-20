/* Tarun Silks service worker.
 * - HTML: network with a static offline page
 * - Hashed /assets/*: cache-first (immutable)
 * - NEVER intercepts video, audio or Range requests (that breaks video playback on iPhone Safari)
 * - Never touches /api, /admin or payment pages
 */
const VERSION = 'ts-__BUILD_ID__';
const SHELL = `${VERSION}-shell`;
const ASSETS = `${VERSION}-assets`;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(SHELL).then((c) => c.addAll(['/offline.html', '/icons/icon-192.png', '/manifest.webmanifest'])),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('ts-') && !k.startsWith(VERSION + '-')).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('range')) return; // iPhone video
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.destination === 'video' || req.destination === 'audio') return;
  if (/\.(mp4|webm|mov|m4v|mp3|m4a|ogg|wav)$/i.test(url.pathname)) return;
  if (/^\/(api|admin|checkout|order|account|signin|bag|track|__)\b/.test(url.pathname)) return;
  if (url.pathname === '/sw.js') return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(async () => (await caches.match('/offline.html')) || new Response('Offline', { status: 503 })),
    );
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok && !res.headers.get('content-type')?.includes('text/html')) {
              const copy = res.clone();
              caches.open(ASSETS).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }
});

self.addEventListener('push', event => {
  if (!event.data) return;
  let data;
  try { data = event.data.json().data; } catch { return; }
  if (!data?.title || !data.body) return;
  event.waitUntil(self.registration.showNotification(data.title, {
    body: data.body, icon: '/icons/icon-192.png', data: { path: data.path }
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const path = event.notification.data?.path;
  const safe = typeof path === 'string' && /^\/(?:shop|collections\/[a-z0-9-]+|products\/[a-z0-9-]+)?$/.test(path);
  event.waitUntil(self.clients.openWindow(new URL(safe ? path : '/', self.location.origin).href));
});
