import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { X, Download, Bell, Share } from 'lucide-react';
import { useAuth, useBoot } from '@/store';
import { post } from '@/lib/api';
import { isIOS, isInstagram } from '@/lib/device';

const key = 'ts-alert-device';
function saved(k: string) {
  try { return localStorage.getItem(k) || ''; } catch { return ''; }
}
function save(k: string, value: string) {
  try { localStorage.setItem(k, value); } catch {}
}
async function messaging() {
  const b = useBoot.getState().boot!;
  const [{ initializeApp }, sdk] = await Promise.all([import('firebase/app'), import('firebase/messaging')]);
  if (!await sdk.isSupported()) throw Error('unsupported');
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => setTimeout(() => reject(Error('worker')), 12000)),
  ]);
  if (!reg?.active) throw Error('worker');
  return { sdk, client: sdk.getMessaging(initializeApp(b.firebase!)), options: { vapidKey: b.pushKey, serviceWorkerRegistration: reg } };
}
async function register() {
  const { sdk, client, options } = await messaging();
  const token = await sdk.getToken(client, options);
  const previous = saved(key);
  await post('/push/subscribe', { token, platform: isIOS() ? 'iPhone or iPad' : /Android/i.test(navigator.userAgent) ? 'Android' : 'Desktop' });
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
  const supported = !!(boot?.pushKey && boot.firebase?.messagingSenderId && boot.firebase.appId &&
    'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator);
  const appleGuide = !app && isIOS();
  const snooze = app ? 'ts-alert-later' : appleGuide ? 'ts-ios-guide-later' : 'ts-install-later';
  const shopping = pathname === '/' || (/^\/(shop|collections|products|edits|account|track)(\/|$)/.test(pathname));
  const eligible = isInstagram() ? false : app ? supported && !subscribed && Notification.permission !== 'denied'
    : enabled && (native || isIOS() || /Android/i.test(navigator.userAgent)) && (native || !saved('ts-installed'));
  useEffect(() => {
    if (!ready || !app || !supported) return;
    if (Notification.permission === 'granted') {
      // Automatically register (or refresh token) whenever permission is already granted — even if storage was cleared.
      void register().then(() => setSubscribed(true)).catch(() => {});
    } else if (saved(key)) {
      setSubscribed(false);
      void post('/push/unsubscribe', { token: saved(key) }).then(() => save(key, '')).catch(() => {});
    }
  }, [ready, app, supported, account]);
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
    // In the installed app, remind again in 24h until alerts are enabled (vs 7 days for the install invite).
    save(snooze, String(Date.now() + (app ? 86400000 : 7 * 86400000)));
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
          setNote('Alerts are off. Allow notifications in your device settings to enable them.');
          return;
        }
        await register();
        setSubscribed(true);
        setNote('New arrivals and offers are on for this device.');
        dismiss();
      }
    } catch { setNote('Could not update alerts. Check your connection and try again.'); }
    finally { setBusy(false); }
  }
  const button = <button className="ts-update-action" disabled={busy} onClick={app ? toggle : () => { dismiss(); install(); }}>
    {app ? <Bell size={16}/> : <Download size={16}/>}
    {app ? busy ? 'Updating…' : subscribed ? 'Turn off alerts' : 'Enable alerts' : native ? 'Install app' : 'How to install'}
  </button>;
  return <>
    {app && (supported || subscribed) && <div className="my-3">{button}<p role="status">{note}</p></div>}
    {visible && shopping && (eligible || (app && note && !subscribed)) && createPortal(<aside aria-label="Tarun Silks app" className="ts-update">
      <img width="52" height="52" src="/icons/icon-192.png" alt=""/>
      {appleGuide ? <div>
        <strong>Install Tarun Silks on your {navigator.userAgent.includes('iPhone') ? 'iPhone' : 'iPad'}</strong>
        <AppleSteps />
        <p>Missing the option? Tap <b>Edit Actions</b> at the bottom of the Share menu.</p>
        <button className="ts-update-action" onClick={dismiss}>Got it</button>
      </div> : <div><strong>{app ? 'Be first to see new sarees' : 'Tarun Silks on your home screen'}</strong>
        <p>{app ? 'Tap Enable alerts once to receive new sarees, offers, and updates right on this device. Works for guests too — turn off anytime in the footer.' : 'Shop new sarees in one tap. Choose alerts for new arrivals and offers after installation.'}</p>
        {note && <p role="status">{note}</p>}
        <div className="flex flex-wrap items-center gap-2">{button}<button className="ts-later" onClick={dismiss}>Not now</button></div>
      </div>}
      <button aria-label="Dismiss" className="ts-invite-close" onClick={dismiss}><X size={18}/></button>
    </aside>, document.body)}
  </>;
}
