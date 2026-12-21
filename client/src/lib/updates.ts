// Keep waiting updates available when registration finishes before React mounts.
let waiting: ServiceWorker | null = null;
const listeners = new Set<() => void>();
export const getUpdate = () => waiting;
export function watchUpdate(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
function publish(worker: ServiceWorker | null) {
  waiting = worker;
  listeners.forEach(fn => fn());
}

export function registerUpdates() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  let requested = false;
  sw.addEventListener('controllerchange', () => {
    publish(null);
    // Another tab may update while this one contains an unsaved form or payment.
    if (requested) { requested = false; location.reload(); }
  });
  window.addEventListener('ts-apply-update', () => {
    if (!waiting) return;
    requested = true;
    waiting.postMessage('skip-waiting');
  });
  void sw.register('/sw.js', { updateViaCache: 'none' }).then(reg => {
    function inspect() {
      if (reg.waiting && sw.controller) publish(reg.waiting);
      const next = reg.installing;
      if (!next) return;
      next.addEventListener('statechange', () => {
        if (next.state === 'installed' && sw.controller) publish(next);
        if (next.state === 'redundant' && waiting === next) publish(null);
      });
    }
    inspect();
    reg.addEventListener('updatefound', inspect);
    let last = Date.now();
    function check() {
      if (document.hidden || !navigator.onLine || Date.now() - last < 60000) return;
      last = Date.now();
      void reg.update().catch(() => { last = 0; });
    }
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', check);
    window.setInterval(check, 3600000);
  }).catch(() => {
    window.addEventListener('online', () => { void sw.register('/sw.js').catch(() => {}); }, { once: true });
  });
}
