import { useSyncExternalStore } from 'react';

/**
 * Instant live updates for the storefront & admin:
 * 1. EventSource('/api/live') receives server bumps in milliseconds whenever any admin saves.
 * 2. BroadcastChannel('ts-live') syncs open tabs in the same browser in <1 ms.
 * 3. focus/visibilitychange wakes mobile tabs back up with a fresh check.
 */
let liveVersion = 0;
let lastServerVersion = 0;
let started = false;
let source: EventSource | null = null;
let channel: BroadcastChannel | null = null;
const listeners = new Set<() => void>();
const resetters = new Set<() => void>();

export function onLiveInvalidation(fn: () => void) {
  resetters.add(fn);
  return () => {
    resetters.delete(fn);
  };
}

function emit(serverVersion?: number) {
  if (serverVersion && serverVersion <= lastServerVersion) return;
  if (serverVersion) lastServerVersion = serverVersion;
  liveVersion += 1;
  resetters.forEach((fn) => fn());
  listeners.forEach((fn) => fn());
}

export function noteServerVersion(raw: string | null) {
  if (!raw) return;
  const v = Number(raw);
  if (!Number.isFinite(v) || v <= 0) return;
  if (lastServerVersion === 0) {
    lastServerVersion = v;
    return;
  }
  if (v > lastServerVersion) emit(v);
}

export function publishLocalChange() {
  const v = Date.now();
  try {
    channel?.postMessage({ version: v });
  } catch {
    /* ignore */
  }
  // Defer so the caller's await/state update completes before live subscribers refresh.
  window.setTimeout(() => emit(v), 0);
}

export const getLiveVersion = () => liveVersion;

export function subscribeLiveVersion(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useLiveVersion() {
  return useSyncExternalStore(subscribeLiveVersion, getLiveVersion);
}

export function startLiveSync() {
  if (started || typeof window === 'undefined') return;
  started = true;

  if ('BroadcastChannel' in window) {
    try {
      channel = new BroadcastChannel('ts-live');
      channel.onmessage = (ev) => {
        const v = Number((ev.data as { version?: unknown } | null)?.version);
        if (Number.isFinite(v) && v > 0) emit(v);
      };
    } catch {
      channel = null;
    }
  }

  const connect = () => {
    if (source || !('EventSource' in window)) return;
    try {
      source = new EventSource('/api/live');
      source.onmessage = (ev) => {
        try {
          const v = Number((JSON.parse(ev.data) as { version?: unknown })?.version);
          if (!Number.isFinite(v) || v <= 0) return;
          if (lastServerVersion === 0) {
            lastServerVersion = v;
            return;
          }
          if (v > lastServerVersion) emit(v);
        } catch {
          /* ignore malformed keepalive */
        }
      };
      source.onerror = () => {
        // EventSource automatically retries; if closed permanently, reconnect cleanly.
        if (source?.readyState === EventSource.CLOSED) {
          source = null;
          window.setTimeout(connect, 4000);
        }
      };
    } catch {
      source = null;
    }
  };

  const checkOnWake = () => {
    if (document.hidden || !navigator.onLine) return;
    void fetch('/api/health', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { version?: unknown } | null) => {
        const v = Number(d?.version);
        if (Number.isFinite(v) && v > lastServerVersion) {
          if (lastServerVersion === 0) lastServerVersion = v;
          else emit(v);
        }
      })
      .catch(() => {});
    if (!source) connect();
  };

  connect();
  window.addEventListener('online', checkOnWake);
  window.addEventListener('focus', checkOnWake);
  document.addEventListener('visibilitychange', checkOnWake);
}
