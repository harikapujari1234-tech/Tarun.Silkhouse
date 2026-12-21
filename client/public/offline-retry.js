// Only loaded by the static fallback for failed GET navigations.
(() => {
  let checking = false;
  async function reconnect() {
    if (checking || !navigator.onLine || document.hidden) return;
    checking = true;
    try {
      const result = await fetch('/api/health', { cache: 'no-store', credentials: 'omit' });
      if (result.ok && (await result.json()).ok === true) {
        location.reload();
        return;
      }
    } catch { /* Keep the manual retry link available. */ }
    checking = false;
  }
  window.addEventListener('online', reconnect);
  document.addEventListener('visibilitychange', reconnect);
})();
