import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
type Prompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
let offer: Prompt | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  offer = e as Prompt;
});
const standalone = () =>
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone;
export function Install() {
  const [hidden, hide] = useState(!!standalone());
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const done = () => {
      offer = null;
      hide(true);
    };
    window.addEventListener('appinstalled', done);
    return () => window.removeEventListener('appinstalled', done);
  }, []);
  if (hidden) return null;
  const apple =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  async function install() {
    if (offer) {
      const current = offer;
      offer = null;
      try {
        await current.prompt();
        if ((await current.userChoice).outcome === 'accepted') hide(true);
        return;
      } catch {}
    }
    dialog.current?.showModal();
  }
  return (
    <>
      <button
        type="button"
        className="my-3 inline-flex items-center gap-2 rounded-full border border-current px-4 py-2 text-sm"
        onClick={install}
      >
        <Download size={16} />
        Install Tarun Silks
      </button>
      <dialog
        ref={dialog}
        className="m-auto w-[min(90vw,390px)] rounded-2xl bg-white p-6 text-left text-[#30141a] backdrop:bg-black/45"
        aria-label="Install Tarun Silks"
      >
        <img src="/icons/icon-192.png" className="mb-3 h-14 w-14 rounded-xl" alt="" />
        <h2 className="font-serif text-3xl">Add to Home Screen</h2>
        <div className="my-4 text-base leading-7">
          {apple
            ? 'Open this site in Safari. Tap Share, then Add to Home Screen. Turn on Open as Web App if shown and tap Add.'
            : 'Open this site in Chrome. From the browser menu choose Install app or Add to Home screen, then confirm. If unavailable, check whether the app is already installed.'}
        </div>
        <form method="dialog">
          <button className="btn-primary w-full">Close</button>
        </form>
      </dialog>
    </>
  );
}
