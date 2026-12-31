import { AppUpdates, AppleSteps } from './AppUpdates';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, X } from 'lucide-react';
import { isIOS, isStandalone, isInstagram } from '@/lib/device';
import { reportAppInstall } from '@/lib/pushTrack';
import { useBoot, useUI } from '@/store';
import { Wordmark } from './Ornaments';
import './install.css';

type Prompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
const early = window as Window & { tsInstallOffer?: Prompt };
let offer: Prompt | null = early.tsInstallOffer ?? null;
if (offer) { try { localStorage.removeItem("ts-installed"); } catch {} }
delete early.tsInstallOffer;
let installed = false;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  offer = e as Prompt;
  delete early.tsInstallOffer;
  installed = false;
  try { localStorage.removeItem('ts-installed'); } catch {}
});
window.addEventListener('appinstalled', () => {
  installed = true;
  try { localStorage.setItem('ts-installed', '1'); } catch {}
  offer = null;
  reportAppInstall(true, 'installed');
});

export function Install() {
  const store = useBoot(b => b.boot?.store);
  const [app, setApp] = useState(isStandalone);
  const [completed, setCompleted] = useState(installed);
  const [native, setNative] = useState(!!offer);
  const toast = useUI(s => s.toast);
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const apple = isIOS();
  const android = /Android/i.test(navigator.userAgent);
  const message = store?.welcomeText?.trim();
  const title = store?.welcomeTitle?.trim();
  const enabled = store?.installPrompt !== false && !isInstagram() && !completed;
  const welcome = !!store?.welcomeEnabled && !!(message || title);

  useEffect(() => {
    const display = matchMedia('(display-mode: standalone)');
    const sync = () => {
      setApp(isStandalone());
      setCompleted(installed);
      setNative(!!offer);
      if (offer) setHelp(false);
    };
    const done = () => {
      dialog.current?.close();
      sync();
      toast('Tarun Silks installed. Open it from your apps.');
    };
    sync();
    display.addEventListener?.('change', sync);
    window.addEventListener('pageshow', sync);
    window.addEventListener('beforeinstallprompt', sync);
    window.addEventListener('appinstalled', done);
    return () => {
      display.removeEventListener?.('change', sync);
      window.removeEventListener('pageshow', sync);
      window.removeEventListener('beforeinstallprompt', sync);
      window.removeEventListener('appinstalled', done);
    };
  }, [toast]);

  function open() {
    setHelp(!apple && !offer);
    dialog.current?.showModal();
  }
  async function install() {
    if (busy || installed || isStandalone()) return;
    const current = offer;
    if (!current) return setHelp(true);
    offer = null;
    setNative(false);
    setBusy(true);
    try {
      await current.prompt();
      const choice = await current.userChoice;
      if (choice.outcome === 'dismissed') toast('You can install later from the bottom of the page.');
      dialog.current?.close();
    } catch {
      dialog.current?.showModal();
      setHelp(true);
    } finally {
      setBusy(false);
    }
  }
  const canInstall = !app && enabled;
  const updates = <AppUpdates app={app} enabled={enabled} native={native} install={() => {
    if (offer && !apple) void install();
    else open();
  }} />;
  if (!canInstall) return updates;
  return <>
    {updates}
    {canInstall && <button type="button" className="my-3 inline-flex items-center gap-2 rounded-full border border-current px-4 py-2 text-sm" disabled={busy} onClick={open}>
      <Download size={16} /> Install Tarun Silks
    </button>}
    {createPortal(<dialog ref={dialog} className="ts-invite" aria-labelledby="ts-invite-title"
      onClose={() => { setHelp(false); }} onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div className="ts-invite-body">
        <button className="ts-invite-close" aria-label="Close" onClick={() => dialog.current?.close()}><X size={19}/></button>
        <div className="ts-seal"><Wordmark logoUrl={store?.logoUrl}/></div>
        <h2 id="ts-invite-title">{welcome && title || (canInstall ? 'Install Tarun Silks' : 'Welcome to Tarun Silks')}</h2>
        {welcome && message && <p>{message}</p>}
        {canInstall && <>
          {apple ? <AppleSteps /> : help ? <p role="status">{android
            ? 'Open this page in Chrome. Tap ⋮, choose Add to Home screen, then Install. If Install is unavailable, you can create a shortcut or check your apps.'
            : 'Open this page in Chrome or Edge and look for the install icon in the address bar or the browser menu.'}</p> : <>
            {!(welcome && message) && <p>Keep your favourite sarees and orders just a tap away.</p>}
            <button className="ts-install-action" disabled={busy} onClick={install}><Download size={18}/> {busy ? 'Installing…' : 'Install app'}</button>
          </>}
        </>}
        <button className={canInstall && !apple && !help ? 'ts-later' : 'ts-install-action'} onClick={() => dialog.current?.close()}>
          {canInstall && !apple && !help ? 'Not now' : 'Close'}
        </button>
      </div>
    </dialog>, document.body)}
  </>;
}
