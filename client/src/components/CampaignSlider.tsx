import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { get } from '@/lib/api';
import { useLiveVersion } from '@/lib/live';
import './campaign.css';

export function blankBanner() {
  return {
    id: crypto.randomUUID(),
    name: 'New campaign',
    enabled: false,
    mode: 'custom',
    desktop: '',
    mobile: '',
    headline: 'Summer Sale',
    kicker: 'Tarun Silks',
    offer: '',
    body: 'Discover our latest sarees',
    button: 'Shop now',
    ink: '#78152a',
    bg: '#ffebd1',
    accent: '#991b37',
    code: '',
    target: '/shop',
    start: '',
    end: '',
  };
}
export type Banner = ReturnType<typeof blankBanner>;
export function BannerArt({ b, mobile = false }: { b: Banner; mobile?: boolean }) {
  const src = mobile && b.mobile ? b.mobile : b.desktop;
  return (
    <div
      className={'promo-art ' + (b.mode === 'image' ? 'poster' : 'designed') + (mobile ? ' compact' : '')}
      style={{ color: b.ink, backgroundColor: b.bg }}
    >
      {src ? (
        <img src={src} alt={b.mode === 'image' ? b.headline || 'Shop featured collection' : ''} />
      ) : (
        <div className="promo-silk" />
      )}
      {b.mode === 'custom' && (
        <div className="promo-text">
          <small>{b.kicker}</small>
          <strong>{b.headline}</strong>
          {b.offer && <em>{b.offer}</em>}
          <p>{b.body}</p>
          {b.code && <b>Use code {b.code}</b>}
          <span style={{ backgroundColor: b.accent }}>{b.button}</span>
        </div>
      )}
    </div>
  );
}
export default function CampaignSlider({ fallback, fallbackCount=3 }: { fallbackCount?:number; fallback: null | ((index:number)=>React.ReactNode) }) {
  const [slides, set] = useState<Banner[]>([]),
    [at, go] = useState(0),
    [pause, stop] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches),
    [hover, over] = useState(false),
    [focus, focused] = useState(false);
  const [mobile, resize] = useState(() => innerWidth < 700);
  const start = useRef([0, 0]),
    swiped = useRef(false);
  const liveVersion = useLiveVersion();
  useEffect(() => {
    let live = true;
    const load = () =>
      get<{ items: Banner[] }>('/banners')
        .then((r) => {
          if (live) set(r.items);
        })
        .catch(() => {
          if (live) set([]);
        });
    const onResize = () => resize(innerWidth < 700);
    void load();
    const id = setInterval(load, 30000);
    window.addEventListener('resize', onResize);
    window.addEventListener('focus', load);
    return () => {
      live = false;
      clearInterval(id);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('focus', load);
    };
  }, [liveVersion]);
  const stage = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const n = slides.length || (fallback?fallbackCount:0);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, [n]);
  const move = (d: number) => go((i) => (i + d + n) % n);
  useEffect(() => {
    if (!visible || n < 2 || pause || hover || focus) return;
    const id = setInterval(() => go((i) => (i + 1) % n), 5000);
    return () => clearInterval(id);
  }, [n, pause, hover, focus, at, visible]);
  if (!n) return null;
  const b = slides[at % n];
  return (
    <section
      ref={stage}
      className="promo-stage"
      aria-label="Featured collections"
      onMouseEnter={() => over(matchMedia('(hover:hover)').matches)}
      onMouseLeave={() => over(false)}
      onFocus={e => focused(e.target.matches(':focus-visible'))}
      onBlur={() => focused(false)}
      onTouchStart={(e) => {
        start.current = [e.touches[0].clientX, e.touches[0].clientY];
        swiped.current = false;
      }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - start.current[0];
        if (n > 1 && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - start.current[1])) {
          move(dx < 0 ? 1 : -1);
          swiped.current = true;
        }
      }}
    >
      {!b ? fallback?.(at%n) : <Link
        key={b.id}
        to={b.target}
        onClick={(e) => {
          if (swiped.current) {
            e.preventDefault();
            swiped.current = false;
            return;
          }
          if (b.code) sessionStorage.setItem('ts-promo', b.code);
          else sessionStorage.removeItem('ts-promo');
        }}
      >
        <BannerArt b={b} mobile={mobile} />
      </Link>}
      {n > 1 && (
        <>
          <button className="promo-prev" aria-label="Previous banner" onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <button className="promo-next" aria-label="Next banner" onClick={() => move(1)}>
            <ChevronRight />
          </button>
          <div className="promo-dots">
            {Array.from({length:n},(_, i) => (
              <button key={i} aria-label={'Slide ' + (i + 1)} aria-current={at % n === i} onClick={() => go(i)} />
            ))}
            <button aria-label={pause ? 'Play' : 'Pause'} onClick={() => stop(!pause)}>
              {pause ? <Play /> : <Pause />}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
