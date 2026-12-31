import { post } from './api';
import { isIOS } from './device';

const INSTALL_ID_KEY = 'ts-install-id';
const INSTALL_PING_KEY = 'ts-install-ping-at';

export type PushPlatform = 'Android' | 'iPhone or iPad' | 'Desktop';

export function detectPlatform(): PushPlatform {
  if (isIOS()) return 'iPhone or iPad';
  if (/Android/i.test(navigator.userAgent)) return 'Android';
  return 'Desktop';
}

export function detectBrowser(): string {
  const ua = navigator.userAgent;
  if (/EdgA?|EdgiOS/i.test(ua)) return 'Edge';
  if (/OPR|Opera/i.test(ua)) return 'Opera';
  if (/SamsungBrowser/i.test(ua)) return 'Samsung Internet';
  if (/CriOS|Chrome/i.test(ua) && !/Chromium/i.test(ua)) return 'Chrome';
  if (/FxiOS|Firefox/i.test(ua)) return 'Firefox';
  if (/Safari/i.test(ua)) return 'Safari';
  return 'Other';
}

function getOrCreateInstallId(): string {
  try {
    const existing = localStorage.getItem(INSTALL_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{12,64}$/.test(existing)) return existing;
    const fresh = (typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`);
    localStorage.setItem(INSTALL_ID_KEY, fresh);
    return fresh;
  } catch {
    return '';
  }
}

/**
 * Records that this device installed or opened the installed Tarun Silks PWA,
 * independent of whether the user has tapped Allow on push notifications yet.
 */
export function reportAppInstall(force = false, source: 'installed' | 'standalone' = 'standalone') {
  const deviceId = getOrCreateInstallId();
  if (!deviceId) return;
  try {
    const last = Number(localStorage.getItem(INSTALL_PING_KEY) || '0');
    if (!force && last && Date.now() - last < 6 * 3600_000) return;
    localStorage.setItem(INSTALL_PING_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
  const notifPermission = typeof Notification !== 'undefined' ? Notification.permission : 'default';
  void post('/push/install', {
    deviceId,
    platform: detectPlatform(),
    browser: detectBrowser(),
    source,
    alerts: notifPermission === 'granted' ? 'granted' : notifPermission === 'denied' ? 'denied' : 'default',
  }).catch(() => {
    try { localStorage.removeItem(INSTALL_PING_KEY); } catch {}
  });
}
