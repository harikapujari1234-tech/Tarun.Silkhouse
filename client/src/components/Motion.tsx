import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Reset only on route changes. Wheel, keyboard and touch scrolling stay native. */
export function RouteScrollReset() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}
