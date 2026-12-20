import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ExternalLink, X } from 'lucide-react';
import { browserLink, isInstagram, isIOS } from '@/lib/device';

export function InstagramBar() {
  const { pathname, search, hash } = useLocation();
  const [closed, close] = useState(false);
  const [help, setHelp] = useState('');
  const [copy, setCopy] = useState('');
  if (closed || !isInstagram()) return null;
  const apple = isIOS();
  const current = new URL(window.location.href);
  current.pathname = pathname;
  current.search = search;
  current.hash = hash;
  const url = current.href;
  const label = apple ? 'Open in Safari' : 'Open in browser';
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopy('Copied');
    } catch {
      setCopy('Select link');
    }
  }
  return <aside className="ig-browser" aria-label="External browser">
    <div className="ig-row">
      <a href={browserLink(url, apple)} onClick={() => { setHelp(url); setCopy(''); }}>
        <ExternalLink aria-hidden="true" />{label}
      </a>
      <button type="button" aria-label="Dismiss browser suggestion" onClick={() => close(true)}><X /></button>
    </div>
    {help === url && <div className="ig-help" role="status">
      Still in Instagram? Tap <b>⋯</b> and choose <b>Open in external browser</b>, or paste the link into {apple ? 'Safari' : 'your browser'}.
      {copy === 'Select link'
        ? <input aria-label="Page link" readOnly value={url} onFocus={e => e.target.select()} />
        : <button type="button" onClick={copyLink}>{copy || 'Copy link'}</button>}
    </div>}
  </aside>;
}
