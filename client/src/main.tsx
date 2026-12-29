import { registerUpdates } from './lib/updates';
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

type RecoveryState = { failed: boolean; detail: string; isChunk: boolean };

class PageRecovery extends Component<{ children: ReactNode }, RecoveryState> {
  state: RecoveryState = { failed: false, detail: '', isChunk: false };

  static getDerivedStateFromError(error: Error): RecoveryState {
    const msg = String(error?.message || error || '');
    const isChunk = /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|unable to preload css/i.test(msg);
    return { failed: true, detail: msg.slice(0, 220), isChunk };
  }

  componentDidCatch(error: Error, info: { componentStack?: string }) {
    console.error('[PageRecovery]', error, info?.componentStack);
    const msg = String(error?.message || '');
    // A deployment can retire a lazy chunk while any page (storefront or admin) is open.
    if (!navigator.onLine) return;
    if (!/failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|unable to preload css/i.test(msg)) return;
    try {
      const key = 'ts-last-module-retry';
      const now = Date.now();
      if (now - Number(sessionStorage.getItem(key)) < 60000) return;
      sessionStorage.setItem(key, String(now));
      location.reload();
    } catch {
      // Storage disabled. Leave recovery in the user's hands.
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" style={{ textAlign: 'center', padding: '15vh 1rem', maxWidth: 560, margin: '0 auto' }}>
        <h1>We couldn’t load this page</h1>
        <p>{this.state.isChunk ? 'A new version of the site was just published.' : 'Check your connection and try again.'}</p>
        {this.state.detail && (
          <p style={{ fontSize: 12, opacity: 0.7, marginTop: 10, wordBreak: 'break-word', fontFamily: 'monospace' }}>
            {this.state.detail}
          </p>
        )}
        <button
          type="button"
          style={{ padding: '12px 24px', margin: 16, background: '#70152a', color: 'white', borderRadius: 24 }}
          onClick={() => location.reload()}
        >
          Try again
        </button>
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

if (import.meta.env.PROD) registerUpdates();
