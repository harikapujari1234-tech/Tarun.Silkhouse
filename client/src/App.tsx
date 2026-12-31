import { useState as ReactUseState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { lazy, Suspense, useEffect, useLayoutEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { RouteScrollReset } from '@/components/Motion';
import { BagDrawer, ConsentBanner, SearchOverlay, UpdatePrompt } from '@/components/Overlays';
import { EASE, Spinner, Toasts } from '@/components/ui';
import { pageview } from '@/lib/analytics';
import { initAuth } from '@/lib/auth';
import { isStandalone } from '@/lib/device';
import { startLiveSync, useLiveVersion } from '@/lib/live';
import { reportAppInstall } from '@/lib/pushTrack';
import { useBoot } from '@/store';
import Home, { BoutiqueHeader, BoutiqueFooter, CustomerReviews } from '@/pages/Boutique';

const Shop = lazy(() => import('@/pages/Shop'));
const Product = lazy(() => import('@/pages/Product'));
const Checkout = lazy(() => import('@/pages/Checkout'));
const Orders = lazy(() => import('@/pages/Orders').then((m) => ({ default: m.OrderConfirmed })));
const Track = lazy(() => import('@/pages/Orders').then((m) => ({ default: m.Track })));
const SignIn = lazy(() => import('@/pages/Account').then((m) => ({ default: m.SignIn })));
const Account = lazy(() => import('@/pages/Account').then((m) => ({ default: m.Account })));
const Wishlist = lazy(() => import('@/pages/Account').then((m) => ({ default: m.Wishlist })));
const ContentPage = lazy(() => import('@/pages/Content').then((m) => ({ default: m.ContentPage })));
const Journal = lazy(() => import('@/pages/Content').then((m) => ({ default: m.Journal })));
const NotFound = lazy(() => import('@/pages/Content').then((m) => ({ default: m.NotFound })));
const Admin = lazy(() => import('@/admin/Admin'));

function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center text-gold">
      <Spinner />
    </div>
  );
}

function Offer() {
  const boot = useBoot((s) => s.boot),
    o = boot?.store.offer;
  const [now, tick] = ReactUseState(Date.now);
  useEffect(() => {
    if (o?.enabled) {
      const id = setInterval(() => tick(Date.now()), 1000);
      return () => clearInterval(id);
    }
  }, [o]);
  if (!o?.enabled || now < Date.parse(o.start) || now >= Date.parse(o.end)) return null;
  const left = Math.ceil((Date.parse(o.end) - now) / 1000);
  return (
    <div className="bg-maroon px-3 py-2 text-center text-sm text-white">
      {o.name} · {o.percent}% off {o.minQty}+{' '}
      {o.collection ? (boot?.collections.find((c) => c.id === o.collection)?.title ?? 'selected') : 'eligible'} sarees{' '}
      {o.firstOnly ? '· First signed-in order' : ''} · At checkout without coupon · {Math.floor(left / 3600)}h{' '}
      {Math.floor(left / 60) % 60}m {left % 60}s
    </div>
  );
}
const SharedBag = lazy(() => import('./pages/SharedBag'));
function Storefront() {
  const location = useLocation();
  const shopKey = location.pathname.split('/').slice(0, 3).join('/');
  return (
    <>
      <BoutiqueHeader />
      <Offer />
      <main id="main" className="min-h-[70vh]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={shopKey}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: EASE }}
          >
            <Suspense fallback={<Loading />}>
              <Routes location={location}>
                <Route path="/" element={<Home />} />
                <Route path="/reviews" element={<CustomerReviews />} />
                <Route path="/shop" element={<Shop />} />
                <Route path="/collections/:handle" element={<Shop />} />
                <Route path="/edits/:handle" element={<Shop editorial />} />
                <Route path="/products/:slug" element={<Product />} />
                <Route path="/checkout" element={<Checkout />} />
                <Route path="/selection" element={<SharedBag />} />
                <Route path="/bag" element={<Checkout />} />
                <Route path="/order/:number" element={<Orders />} />
                <Route path="/track" element={<Track />} />
                <Route path="/signin" element={<SignIn />} />
                <Route path="/account/*" element={<Account />} />
                <Route path="/wishlist" element={<Wishlist />} />
                <Route path="/pages/:slug" element={<ContentPage />} />
                <Route path="/journal" element={<Journal />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </main>
      <BoutiqueFooter />
      <SearchOverlay />
      <BagDrawer />
      <ConsentBanner />
    </>
  );
}

export default function App() {
  const { boot, error, load } = useBoot();
  useLayoutEffect(() => {
    const splash = document.getElementById('ts-start');
    if (!splash || (!boot && !error)) return;
    let active = true;
    function finish() {
      if (!active) return;
      active = false;
      splash?.remove();
    }
    const motion = document.documentElement.dataset.launch && !error && !boot?.store.maintenance
      && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!motion) return finish();
    const hold = 850;
    const fade = 550;
    let leaving = false;
    function reveal() {
      if (!active || leaving || !splash) return;
      leaving = true;
      window.clearTimeout(timer);
      splash.style.transition = `opacity ${fade}ms ease-in-out ${hold}ms`;
      splash.style.opacity = '0';
      timer = window.setTimeout(finish, hold + fade);
    }
    let timer = window.setTimeout(reveal, 2500);
    const animations = splash.getAnimations?.({ subtree: true });
    if (animations) void Promise.allSettled(animations.map(a => a.finished)).then(reveal);
    return () => {
      active = false;
      window.clearTimeout(timer);
      splash.style.transition = '';
      splash.style.opacity = '';
    };
  }, [boot, error]);
  const location = useLocation();
  const liveVersion = useLiveVersion();
  const bootReady = Boolean(boot);

  useEffect(() => {
    void load();
    startLiveSync();
  }, [load]);
  useEffect(() => {
    if (liveVersion > 0) void load();
  }, [liveVersion, load]);
  useEffect(() => {
    if (bootReady) void initAuth();
  }, [bootReady]);
  useEffect(() => {
    pageview(location.pathname);
  }, [location.pathname]);

  // Immediately record installed app / PWA launches (even on minimal-ui or ?source=pwa start_url).
  useEffect(() => {
    const isPwa =
      isStandalone() ||
      new URLSearchParams(location.search).get('source') === 'pwa' ||
      matchMedia('(display-mode: minimal-ui)').matches ||
      matchMedia('(display-mode: fullscreen)').matches;
    if (isPwa) {
      try { localStorage.setItem('ts-is-pwa', '1'); } catch {}
      reportAppInstall(false, 'standalone');
    } else {
      try {
        if (localStorage.getItem('ts-is-pwa') === '1') reportAppInstall(false, 'standalone');
      } catch {}
    }
  }, [location.search]);

  useEffect(() => {
    const st = boot?.store,
      root = document.documentElement;
    if (!st || location.pathname.startsWith('/admin')) {
      root.style.removeProperty('--maroon');
      delete root.dataset.card;
      delete root.dataset.heading;
      return;
    }
    if (st.favicon)
      document.querySelectorAll<HTMLLinkElement>('link[rel=icon]').forEach((el) => {
        el.href = st.favicon!;
        el.removeAttribute('type');
      });
    root.dataset.card = st.card;
    root.dataset.heading = st.font;
    if (st.accent)
      root.style.setProperty(
        '--maroon',
        st.accent
          .slice(1)
          .match(/../g)!
          .map((v) => parseInt(v, 16))
          .join(' '),
      );
  }, [boot, location.pathname]);
  useEffect(() => {
    if (!error || boot) return;
    const retry = () => void load();
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [error, boot, load]);
  if (boot?.store.maintenance && !/^\/(admin|signin|track|order|account|pages)(\/|$)/.test(location.pathname))
    return (
      <main className="mx-auto max-w-lg p-10 text-center">
        <h1 className="font-serif text-4xl">We’ll be back soon</h1>
        <p className="my-4">Tarun Silks is updating the store.</p>
        <a href="/track">Track your order</a>
      </main>
    );
  if (error && !boot)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-8 text-center">
        <p className="font-serif text-3xl">We could not reach the store</p>
        <p className="mt-2 text-muted">{error}</p>
        <button className="btn-primary mt-6" onClick={() => void load()}>
          Try again
        </button>
      </div>
    );
  if (!boot) return <div role="status" className="grid min-h-screen place-items-center bg-ivory">Loading Tarun Silks…</div>;

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[300] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-ivory"
      >
        Skip to content
      </a>
      <RouteScrollReset />
      {location.pathname.startsWith('/admin') ? (
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/admin/*" element={<Admin />} />
          </Routes>
        </Suspense>
      ) : (
        <Storefront />
      )}
      <Toasts />
      <UpdatePrompt />
    </>
  );
}
