window.addEventListener("beforeinstallprompt", function capture(event) {
  event.preventDefault();
  window.tsInstallOffer = event;
}, { once: true });
// Applies the saved theme before first paint so dark mode never flashes (external file keeps the CSP strict).
(function () {
  try {
    var t = localStorage.getItem('ts-theme') || 'auto';
    var dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.classList.add('dark');
  } catch (e) {}
})();

// Mark only fresh mobile storefront launches, before React or the catalogue loads.
(function () {
  if (!/^\/(?:$|shop\/?$|collections(?:\/|$)|products\/)/.test(location.pathname)) return;
  var app = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (!app && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) &&
      !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return;
  document.documentElement.dataset.launch = app ? 'app' : 'mobile';
  setTimeout(function () { document.getElementById('ts-start')?.remove(); }, 8000);
})();

// Let the first gold stroke paint without waiting for the external font CSS.
document.addEventListener('load', function (event) {
  if (event.target.id === 'ts-fonts') event.target.media = 'all';
}, true);
