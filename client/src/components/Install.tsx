import { useLayoutEffect, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { Download, Share, X } from 'lucide-react';
import { isIOS, isStandalone } from '@/lib/device';
import { useBoot } from '@/store';
import { Wordmark } from './Ornaments';
import './install.css';

type Prompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
let offer: Prompt | null = null;
let installed = false;
let shown = false;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  offer = e as Prompt;
  installed = false;
});
window.addEventListener('appinstalled', () => {
  installed = true;
  offer = null;
  try { localStorage.setItem('ts-installed', '1'); } catch {}
});

export function Install() {
  const store = useBoot(b => b.boot?.store);
  const { pathname } = useLocation();
  const [app, setApp] = useState(() => installed || isStandalone());
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const apple = isIOS();
  const android = /Android/i.test(navigator.userAgent);
  const message = store?.welcomeText?.trim();
  const title = store?.welcomeTitle?.trim();
  const enabled = store?.installPrompt !== false;
  const welcome = !!store?.welcomeEnabled && !!(message || title);

  useEffect(() => {
    const done = () => {
      dialog.current?.close();
      setApp(true);
    };
    window.addEventListener('appinstalled', done);
    return () => window.removeEventListener('appinstalled', done);
  }, []);

  useLayoutEffect(() => {
    const box = dialog.current;
    if (!box || !store || shown || !document.documentElement.dataset.launch) return;
    if (!/^\/(?:$|shop\/?$|collections(?:\/|$)|products\/)/.test(pathname)) return;
    if (!welcome && (app || !enabled)) return;
    try {
      if (!app && !offer && !welcome && localStorage.getItem('ts-installed')) return;
    } catch {}
    const present = () => {
      if (shown || !box.isConnected || !box.showModal || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      box.classList.add('ts-opening');
      box.showModal();
      shown = true;
    };
    if (!document.getElementById('ts-start')) return present();
    window.addEventListener('ts-launch-ready', present, { once: true });
    return () => window.removeEventListener('ts-launch-ready', present);
  }, [store, pathname, app, enabled, welcome]);

  function open() {
    shown = true;
    setHelp(false);
    dialog.current?.showModal();
  }
  async function install() {
    const current = offer;
    if (!current) return setHelp(true);
    offer = null;
    setBusy(true);
    try {
      await current.prompt();
      const { outcome } = await current.userChoice;
      dialog.current?.close();
      if (outcome === 'accepted') setApp(true);
    } catch {
      setHelp(true);
    } finally {
      setBusy(false);
    }
  }
  const canInstall = !app && enabled;
  if (!canInstall && !welcome) return null;
  return <>
    {canInstall && <button type="button" className="my-3 inline-flex items-center gap-2 rounded-full border border-current px-4 py-2 text-sm" onClick={open}>
      <Download size={16} /> Install Tarun Silks
    </button>}
    {createPortal(<dialog ref={dialog} className="ts-invite" aria-labelledby="ts-invite-title"
      onClose={() => { dialog.current?.classList.remove('ts-opening'); setHelp(false); }} onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div className="ts-invite-body">
        <button className="ts-invite-close" aria-label="Close" onClick={() => dialog.current?.close()}><X size={19}/></button>
        <div className="ts-seal"><Wordmark logoUrl={store?.logoUrl}/></div>
        <h2 id="ts-invite-title">{welcome && title || (canInstall ? 'Install Tarun Silks' : 'Welcome to Tarun Silks')}</h2>
        {welcome && message && <p>{message}</p>}
        {canInstall && <>
          {apple ? <ol>
            <li>Open this page in Safari and tap <Share size={16} className="inline"/> <b>Share</b>.</li>
            <li>Choose <b>Add to Home Screen</b>.</li>
            <li>Turn on <b>Open as Web App</b> if shown, then tap <b>Add</b>.</li>
          </ol> : help ? <p role="status">{android
            ? 'Open this page in Chrome. Tap ⋮, choose Add to Home screen, then Install. If Install is unavailable, you can create a shortcut or check your apps.'
            : 'Open this page in Chrome or Edge and look for the install icon in the address bar or the browser menu.'}</p> : <>
            {!(welcome && message) && <p>Keep your favourite sarees and orders just a tap away.</p>}
            <button className="ts-install-action" disabled={busy} onClick={install}><Download size={18}/> {busy ? 'Installing…' : 'Install app'}</button>
          </>}
        </>}
        <button className={canInstall && !apple && !help ? 'ts-later' : 'ts-install-action'} onClick={() => dialog.current?.close()}>
          {canInstall && !apple && !help ? 'Not now' : 'Continue shopping'}
        </button>
      </div>
    </dialog>, document.body)}
  </>;
}
