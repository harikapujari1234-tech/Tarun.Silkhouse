/* Tarun Silks service worker.
 * - HTML: network with a static offline page
 * - Hashed /assets/*: cache-first (immutable)
 * - NEVER intercepts video, audio or Range requests (that breaks video playback on iPhone Safari)
 * - Never caches private data. Offline documents show only a static retry page.
 */
const VERSION = 'ts-__BUILD_ID__';
const SHELL = `${VERSION}-shell`;
const ASSETS = `${VERSION}-assets`;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(SHELL)
      .then((c) =>
        Promise.all([
          c.addAll(['/offline.html', '/offline-retry.js']),
          c.add('/icons/icon-192.png').catch(() => {}),
        ]),
      )
      .then(() => self.skipWaiting()),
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
  if (/^\/(api|__)\b/.test(url.pathname)) return;
  if (url.pathname === '/sw.js') return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(async () => (await caches.open(SHELL).then(c => c.match('/offline.html')).catch(() => null)) || new Response('Offline. Reconnect and reload.', { status: 503 })),
    );
    return;
  }

  if (url.pathname === '/icons/icon-192.png' || url.pathname === '/offline-retry.js') {
    event.respondWith(caches.open(SHELL).then(c => c.match(url.pathname))
      .catch(() => null).then(resource => resource || fetch(req)));
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    // A quota or storage failure must never break a network request.
    const cache = caches.open(ASSETS).catch(() => null);
    const result = cache.then(async c => {
      const hit = await c?.match(req).catch(() => undefined);
      if (hit) return { response: hit };
      const response = await fetch(req);
      const mime = response.headers.get('content-type') || '';
      const save = c && response.status === 200 && !response.redirected && !/text\/html/i.test(mime)
        ? c.put(req, response.clone()).catch(() => {}) : undefined;
      return { response, save };
    });
    event.waitUntil(result.then(r => r.save).catch(() => {}));
    event.respondWith(result.then(r => r.response));
    return;
  }
});

self.addEventListener('push', event => {
  if (!event.data) return;
  let data;
  try {
    const payload = event.data.json();
    data = payload?.data || payload?.notification;
  } catch { return; }
  if (!data?.title || !data.body) return;
  event.waitUntil(self.registration.showNotification(data.title, {
    body: data.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { path: data.path },
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const path = event.notification.data?.path;
  const safe = typeof path === 'string' && /^\/(?:shop|track|collections\/[a-z0-9-]+|products\/[a-z0-9-]+)?$/.test(path);
  event.waitUntil(self.clients.openWindow(new URL(safe ? path : '/', self.location.origin).href));
});
