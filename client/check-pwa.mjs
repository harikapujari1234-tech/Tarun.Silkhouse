import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { transformSync } from 'esbuild';

const read = path => readFileSync(new URL(path, import.meta.url));
const manifest = JSON.parse(read('public/manifest.webmanifest'));
assert.equal(manifest.display, 'standalone');
for (const icon of manifest.icons) {
  const png = read('public' + icon.src);
  assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), icon.sizes);
}
const origin = 'https://tarunsilks.com';
const handlers = {};
let offline = true;
runInNewContext(String(read('public/sw.js')), {
  URL, Response,
  self: { location: { origin }, addEventListener(name, fn) { handlers[name] = fn; } },
  caches: { async open() {
    if (!offline) throw Error('quota');
    return { match: async path => path === '/offline.html' ? new Response('retry') : path === '/icons/icon-192.png' ? new Response('icon') : null };
  } },
  fetch: async () => {
    if (offline) throw Error('offline');
    return new Response('bundle');
  },
});
function request(path, fields = {}) {
  let result;
  handlers.fetch({
    request: { url: origin + path, headers: new Headers(), method: 'GET', mode: 'navigate', ...fields },
    waitUntil() {}, respondWith(p) { result = p; },
  });
  return result;
}
for (const path of ['/admin/products', '/account', '/checkout', '/shop']) {
  assert.equal(await (await request(path)).text(), 'retry');
}
assert.equal(await (await request('/icons/icon-192.png', {mode:'cors'})).text(), 'icon');
assert.equal(request('/api/orders'), undefined);
assert.equal(request('/shop', { method: 'POST' }), undefined);
assert.equal(request('/assets/video', { headers: new Headers({ range: 'bytes=0-' }) }), undefined);
offline = false;
assert.equal(await (await request('/assets/app-abcdefgh.js', { mode: 'cors' })).text(), 'bundle');

const sw = new EventTarget();
let reloads = 0, message;
const reg = new EventTarget();
reg.waiting = { postMessage(value) { message = value; } };
sw.controller = {};
sw.register = async () => reg;
const win = new EventTarget();
win.setInterval = () => {};
const mod = {};
runInNewContext(transformSync(String(read('src/lib/updates.ts')), { loader: 'ts', format: 'cjs' }).code, {
  module: mod, window: win, document: new EventTarget(), navigator: { serviceWorker: sw },
  location: { reload() { reloads++; } },
});
mod.exports.registerUpdates();
await new Promise(resolve => setImmediate(resolve));
assert.equal(mod.exports.getUpdate(), reg.waiting);
sw.dispatchEvent(new Event('controllerchange'));
assert.equal(reloads, 0);
reg.dispatchEvent(new Event('updatefound'));
win.dispatchEvent(new Event('ts-apply-update'));
assert.equal(message, 'skip-waiting');
sw.dispatchEvent(new Event('controllerchange'));
sw.dispatchEvent(new Event('controllerchange'));
assert.equal(reloads, 1);
console.log('Passed icons, offline fallback, request exclusions, storage failure and update lifecycle');

// A failed first registration must retain the same listeners on reconnect.
let attempts = 0;
sw.register = async () => {
  if (++attempts === 1) throw Error('offline');
  return reg;
};
const recovered = {};
runInNewContext(transformSync(String(read('src/lib/updates.ts')), { loader: 'ts', format: 'cjs' }).code, {
  module: recovered, window: win, document: new EventTarget(), navigator: { serviceWorker: sw },
});
recovered.exports.registerUpdates();
await new Promise(resolve => setImmediate(resolve));
win.dispatchEvent(new Event('online'));
await new Promise(resolve => setImmediate(resolve));
assert.equal(attempts, 2);
assert.equal(recovered.exports.getUpdate(), reg.waiting);
console.log('Passed offline registration recovery');

assert.equal(manifest.scope, '/');
assert.equal(manifest.start_url, '/?source=pwa');
assert.equal(manifest.id, manifest.start_url);
assert.match(read('index.html').toString(), /rel="apple-touch-icon" href="\/icons\/apple-touch-icon.png"/);
const apple = read('public/icons/apple-touch-icon.png');
assert.equal(apple.readUInt32BE(16), 180);
assert.equal(apple.readUInt32BE(20), 180);
assert.match(read('public/offline.html').toString(), /src="\/offline-retry.js"/);
const events = new EventTarget();
const doc = new EventTarget();
const nav = { onLine: false };
let healthy = false, retries = 0;
runInNewContext(String(read('public/offline-retry.js')), {
  window: events, document: doc, navigator: nav,
  location: { reload() { retries++; } },
  fetch: async () => Response.json({ ok: healthy }),
});
doc.dispatchEvent(new Event('visibilitychange'));
nav.onLine = true;
events.dispatchEvent(new Event('online'));
await new Promise(resolve => setImmediate(resolve));
assert.equal(retries, 0);
healthy = true;
events.dispatchEvent(new Event('online'));
doc.dispatchEvent(new Event('visibilitychange'));
await new Promise(resolve => setImmediate(resolve));
assert.equal(retries, 1);
console.log('Passed Apple icon, start URL and offline document reconnect checks');
