import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { applyTheme, useUI } from './store';
import './styles.css';

// Follow the OS when theme is "auto"
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
  if (useUI.getState().theme === 'auto') applyTheme('auto');
});

class PageRecovery extends Component<{ children: ReactNode }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    // A deployment can retire a lazy chunk while a shopper is browsing.
    if (!navigator.onLine || !/^\/(products|collections|shop)(\/|$)/.test(location.pathname)) return;
    if (!/failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|unable to preload css/i.test(error?.message)) return;
    try {
      const key = 'ts-last-module-retry';
      const now = Date.now();
      if (now - Number(sessionStorage.getItem(key)) < 60000) return;
      sessionStorage.setItem(key, String(now));
      location.reload();
    } catch {
      // Storage disabled. Leave recovery in the shopper's hands.
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" style={{ textAlign: 'center', padding: '15vh 1rem' }}>
        <h1>We couldn’t load this page</h1>
        <p>Check your connection and try again.</p>
        <button type="button" style={{ padding: '12px 24px', margin: 16, background: '#70152a', color: 'white', borderRadius: 24 }} onClick={() => location.reload()}>Try again</button>
        <a href="/">Back to home</a>
      </main>
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <PageRecovery><App /></PageRecovery>
    </BrowserRouter>
  </StrictMode>,
);

// Service worker: registered after load, never in dev. Asks to refresh when a new version is waiting.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        const announce = (w: ServiceWorker | null) => w && navigator.serviceWorker.controller && window.dispatchEvent(new CustomEvent('ts-sw-update', { detail: w }));
        if (reg.waiting) announce(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw?.addEventListener('statechange', () => nw.state === 'installed' && announce(nw));
        });
        setInterval(() => void reg.update(), 60 * 60 * 1000);
      })
      .catch(() => {});
    const upgrading = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!upgrading || reloaded) return;
      reloaded = true;
      location.reload();
    });
  });
}
