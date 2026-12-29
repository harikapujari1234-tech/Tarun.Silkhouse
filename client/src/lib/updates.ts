// Silently keeps the service worker up to date in the background — no refresh popup needed.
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
  sw.addEventListener('controllerchange', () => {
    publish(null);
  });
  const activate = (worker: ServiceWorker) => {
    worker.postMessage('skip-waiting');
  };
  const connect = () => void sw.register('/sw.js', { updateViaCache: 'none' }).then(reg => {
    function inspect() {
      if (reg.waiting && sw.controller) {
        publish(null);
        activate(reg.waiting);
      }
      const next = reg.installing;
      if (!next) return;
      next.addEventListener('statechange', () => {
        if (next.state === 'installed' && sw.controller) {
          publish(null);
          activate(next);
        }
        if (next.state === 'redundant' && waiting === next) publish(null);
      });
    }
    inspect();
    reg.addEventListener('updatefound', inspect);
    let last = Date.now();
    function check() {
      if (document.hidden || !navigator.onLine || Date.now() - last < 30000) return;
      last = Date.now();
      void reg.update().catch(() => { last = 0; });
    }
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', check);
    window.setInterval(check, 5 * 60_000);
  }).catch(() => {
    window.addEventListener('online', connect, { once: true });
  });
  connect();
}
