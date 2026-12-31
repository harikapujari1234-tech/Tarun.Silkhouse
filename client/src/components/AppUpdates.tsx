import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { X, Download, Bell, Share } from 'lucide-react';
import { useAuth, useBoot } from '@/store';
import { post } from '@/lib/api';
import { isIOS, isInstagram } from '@/lib/device';
import { detectBrowser, detectPlatform, reportAppInstall } from '@/lib/pushTrack';

const key = 'ts-alert-device';
function saved(k: string) {
  try { return localStorage.getItem(k) || ''; } catch { return ''; }
}
function save(k: string, value: string) {
  try { localStorage.setItem(k, value); } catch {}
}
async function messaging() {
  const b = useBoot.getState().boot!;
  const [{ initializeApp, getApps, getApp }, sdk] = await Promise.all([
    import('firebase/app'),
    import('firebase/messaging'),
  ]);
  if (!await sdk.isSupported()) throw Error('Notifications are not supported in this browser.');
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => setTimeout(() => reject(Error('Service worker not ready — reload and try again.')), 12000)),
  ]);
  if (!reg?.active) throw Error('Service worker not active — reload and try again.');
  // Reuse the default Firebase app if Auth already initialized it (avoids app/duplicate-app errors).
  const fbApp = getApps().length ? getApp() : initializeApp(b.firebase!);
  return { sdk, client: sdk.getMessaging(fbApp), options: { vapidKey: b.pushKey, serviceWorkerRegistration: reg } };
}
function formatPushError(e: unknown): string {
  const err = e as { name?: string; code?: string | number; message?: string };
  if (err?.code === 20 || err?.name === 'AbortError') {
    return 'push service unavailable in this browser';
  }
  if (typeof err?.code === 'string' && err.code) return err.code;
  if (err?.name && err.name !== 'Error') return err.message ? `${err.name}: ${err.message}` : err.name;
  return err?.message || '';
}

async function register(mode: 'app' | 'browser') {
  const { sdk, client, options } = await messaging();
  let token = '';
  try {
    token = await sdk.getToken(client, options);
  } catch (e) {
    const err = e as { code?: string | number; name?: string };
    // Auto-recover once if a stale PushSubscription (e.g. after a VAPID key change) causes AbortError.
    if (err?.code === 20 || err?.name === 'AbortError') {
      const existing = await options.serviceWorkerRegistration.pushManager.getSubscription().catch(() => null);
      if (existing) {
        await existing.unsubscribe().catch(() => {});
        token = await sdk.getToken(client, options);
      } else {
        throw e;
      }
    } else {
      throw e;
    }
  }
  if (!token) throw Error('Could not get notification token from Firebase.');
  const previous = saved(key);
  await post('/push/subscribe', {
    token,
    platform: detectPlatform(),
    mode,
    browser: detectBrowser(),
  });
  save(key, token);
  if (previous && previous !== token) await post('/push/unsubscribe', { token: previous }).catch(() => {});
}
export function AppleSteps() {
  return <ol className="ts-apple-steps">
    <li>Open <b>Safari</b>.</li>
    <li>Visit <a href="https://tarunsilks.com/" className="underline">tarunsilks.com</a>.</li>
    <li>Tap <Share size={17} className="inline" aria-hidden="true"/> <b>Share</b> (the square with an upward arrow).</li>
    <li>Scroll down and select <b>Add to Home Screen</b>.</li>
    <li>Turn on <b>Open as Web App</b> if available.</li>
    <li>Tap <b>Add</b>.</li>
  </ol>;
}

export function AppUpdates({ app, enabled, native, install }: { app: boolean; native: boolean; enabled: boolean; install: () => void }) {
  const { pathname } = useLocation();
  const boot = useBoot(b => b.boot);
  const ready = useAuth(a => a.ready);
  const account = useAuth(a => a.user?.id);
  const [subscribed, setSubscribed] = useState(!!saved(key));
  const [visible, show] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  // On iOS, Web Push only works inside the installed Home Screen app. On Android & Desktop it works everywhere.
  const canPushHere = app || !isIOS();
  const supported = !!(canPushHere && boot?.pushKey && boot.firebase?.messagingSenderId && boot.firebase.appId &&
    'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator);
  const appleGuide = !app && isIOS();
  const showAlertPrompt = app && supported && !subscribed && Notification.permission !== 'denied';
  const snooze = showAlertPrompt ? 'ts-alert-later' : appleGuide ? 'ts-ios-guide-later' : 'ts-install-later';
  const shopping = pathname === '/' || (/^\/(shop|collections|products|edits|account|track)(\/|$)/.test(pathname));
  const eligible = isInstagram() ? false : showAlertPrompt
    ? true
    : !app && enabled && (native || isIOS() || /Android/i.test(navigator.userAgent)) && (native || !saved('ts-installed'));

  useEffect(() => {
    if (!ready) return;
    if (app) {
      reportAppInstall(false, 'standalone');
    }
    if (!supported) return;
    if (Notification.permission === 'granted') {
      // Automatically register (or refresh token) whenever permission is granted — even if storage was cleared.
      void register(app ? 'app' : 'browser')
        .then(() => {
          setSubscribed(true);
          if (app) reportAppInstall(true, 'standalone');
        })
        .catch((e) => {
          console.error('[push auto-register]', e);
          const msg = formatPushError(e);
          // Only show background error for real actionable failures (not headless push-service blocks).
          if (msg && msg !== 'push service unavailable in this browser') {
            setNote(`Could not register device for alerts (${msg}).`);
          }
        });
    } else if (saved(key)) {
      setSubscribed(false);
      void post('/push/unsubscribe', { token: saved(key) }).then(() => save(key, '')).catch(() => {});
    }
  }, [ready, supported, account, app]);

  useEffect(() => {
    show(false);
    if (!eligible || !shopping || Number(saved(snooze)) > Date.now()) return;
    let timer: number;
    const check = () => {
      if (document.hidden || document.querySelector('#ts-start,[data-app-update],dialog[open],[aria-modal="true"],[data-cookie-choice],input:focus,textarea:focus')) {
        timer = window.setTimeout(check, 1200);
      } else show(true);
    };
    timer = window.setTimeout(check, app ? 900 : 1800);
    return () => window.clearTimeout(timer);
  }, [eligible, pathname, snooze, shopping, app]);

  function dismiss() {
    show(false);
    save(snooze, String(Date.now() + (showAlertPrompt ? 86400000 : 7 * 86400000)));
  }

  async function toggle() {
    setBusy(true);
    setNote('');
    try {
      if (subscribed) {
        await post('/push/unsubscribe', { token: saved(key) });
        save(key, '');
        setSubscribed(false);
        dismiss();
        setNote('Alerts are off on this device.');
        await messaging().then(({ sdk, client }) => sdk.deleteToken(client)).catch(() => {});
      } else {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
          setNote('Alerts are blocked. Allow notifications in your browser or phone settings to enable them.');
          return;
        }
        await register(app ? 'app' : 'browser');
        setSubscribed(true);
        if (app) reportAppInstall(true, 'standalone');
        setNote('Alerts enabled for this device.');
        dismiss();
      }
    } catch (e) {
      const msg = formatPushError(e);
      console.error('[push]', e);
      setNote(msg ? `Could not update alerts (${msg}).` : 'Could not update alerts. Check your connection and try again.');
    } finally { setBusy(false); }
  }

  const alertBtn = <button type="button" className="ts-update-action" disabled={busy} onClick={toggle}>
    <Bell size={16}/>
    {busy ? 'Updating…' : subscribed ? 'Turn off alerts' : 'Enable alerts'}
  </button>;
  const installBtn = <button type="button" className="ts-update-action" disabled={busy} onClick={() => { dismiss(); install(); }}>
    <Download size={16}/>
    {native ? 'Install app' : 'How to install'}
  </button>;
  const primaryBtn = showAlertPrompt ? alertBtn : installBtn;

  return <>
    {(supported || subscribed) && <div className="my-3">{alertBtn}{note && <p role="status" className="mt-1 text-xs">{note}</p>}</div>}
    {visible && shopping && eligible && createPortal(<aside aria-label="Tarun Silks app" className="ts-update">
      <img width="52" height="52" src="/icons/icon-192.png" alt=""/>
      {appleGuide ? <div>
        <strong>Install Tarun Silks on your {navigator.userAgent.includes('iPhone') ? 'iPhone' : 'iPad'}</strong>
        <AppleSteps />
        <p>Missing the option? Tap <b>Edit Actions</b> at the bottom of the Share menu.</p>
        <button className="ts-update-action" onClick={dismiss}>Got it</button>
      </div> : <div><strong>{showAlertPrompt ? 'Be first to see new sarees' : 'Tarun Silks on your home screen'}</strong>
        <p>{showAlertPrompt ? 'Tap Enable alerts once to receive new sarees, offers, and updates right on this device. Works for guests too — turn off anytime in the footer.' : 'Shop new sarees in one tap. Choose alerts for new arrivals and offers anytime.'}</p>
        {note && <p role="status">{note}</p>}
        <div className="flex flex-wrap items-center gap-2">{primaryBtn}<button className="ts-later" onClick={dismiss}>Not now</button></div>
      </div>}
      <button aria-label="Dismiss" className="ts-invite-close" onClick={dismiss}><X size={18}/></button>
    </aside>, document.body)}
  </>;
}
