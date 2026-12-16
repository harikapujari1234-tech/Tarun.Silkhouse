import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Reset only on route changes. Wheel, keyboard and touch scrolling stay native. */
export function RouteScrollReset() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  useLayoutEffect(observeStorefront, [pathname.startsWith('/admin')]);
  return null;
}

const targets = [
  '.rounds > a', '.story-type', '.guide-section h2', '.guide-tile',
  '.perks > a', '.arrivals h2', '.merch > article', '.explore-weaves h2',
  '.fabric-card', '.weave-community h2', '.weave-community > div > a', '.join',
  '.textile-photos > button', '.textile-info > section', '.textile-more > div > a',
  '.textile-live-facts', '.shop-reveal',
].join(',');

// Leave content visible by default. Only animate once, as each row enters view.
function observeStorefront() {
  const main = document.getElementById('main');
  if (!main || !window.IntersectionObserver || !Element.prototype.animate) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const seen = new WeakSet<Element>();
  const playing = new Map<Element, Animation>();
  const observer = new IntersectionObserver(entries => {
    const positions = new Map<Element | null, number>();
    for (const entry of entries) {
      const el = entry.target;
      if (!entry.isIntersecting || seen.has(el)) continue;
      observer.unobserve(el);
      seen.add(el);
      if (reduced.matches || el.matches(':focus-within') || !el.isConnected) continue;
      const group = el.parentElement;
      const index = positions.get(group) || 0;
      positions.set(group, index + 1);
      const mobile = window.innerWidth < 760;
      const animation = el.animate([
        { opacity: 0, translate: mobile ? '0 14px' : '0 22px' },
        { opacity: 1, translate: '0 0' }
      ], {
        duration: mobile ? 780 : 1050,
        delay: Math.min(index, 6) * (mobile ? 92 : 125),
        easing: 'cubic-bezier(.25,.46,.25,1)', fill: 'backwards'
      });
      playing.set(el, animation);
      animation.onfinish = animation.oncancel = () => playing.delete(el);
    }
  });
  function scan(node: Node, remove = false) {
    if (!(node instanceof Element)) return;
    const register = (el: Element) => {
      if (remove) observer.unobserve(el);
      else if (!seen.has(el)) observer.observe(el);
    };
    if (node.matches(targets)) register(node);
    node.querySelectorAll(targets).forEach(register);
  }
  scan(main);
  const updates = new MutationObserver(records => {
    for (const record of records) {
      record.removedNodes.forEach(node => scan(node, true));
      record.addedNodes.forEach(node => scan(node));
    }
  });
  updates.observe(main, {childList:true, subtree:true});
  const stop = () => playing.forEach(animation => animation.cancel());
  main.addEventListener('focusin', stop);
  reduced.addEventListener?.('change', stop);
  return () => {
    updates.disconnect();
    observer.disconnect();
    stop();
    main.removeEventListener('focusin', stop);
    reduced.removeEventListener?.('change', stop);
  };
}
