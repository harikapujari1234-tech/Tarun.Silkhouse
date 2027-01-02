import { InstagramBar } from '@/components/InstagramBar';
import { Install } from '@/components/Install';
import { ProductCard } from '@/components/ProductCard';
import { detail, icons, readBenefits, validLink } from '@/lib/benefits';
import { CollectionMenu, OccasionGallery, useCollectionLinks, stories } from './CollectionGuide';
import CampaignSlider from '@/components/CampaignSlider';
import { useRef, useState, useEffect, useLayoutEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  Search,
  Heart,
  ShoppingCart,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  ThumbsUp,
  UserRound,
} from 'lucide-react';
import { useBag, useBoot, useAuth, useUI, useWish } from '@/store';
import { useLiveVersion } from '@/lib/live';
import { cached, get, post } from '@/lib/api';

import { useSeo } from '@/lib/hooks';
import { variant } from '@/lib/image';
import type { Card } from '@/lib/types';
import { Framed } from '@/components/ui';
import './boutique.css';
import { SilkEditorial } from './SilkEditorial';
import { Wordmark } from '@/components/Ornaments';
import { StoreSearch, ExploreSarees, Community } from './WeaveStore';
import './weave-store.css';

const occasions = ['office', 'everyday', 'festive', 'party', 'wedding'];
const route = (i: number) => (i === 5 ? '/shop?sale=1' : '/shop?occasion=' + occasions[i]);
const useStore = () => useBoot((s) => s.boot!.store);
const useSection = (type: string) => useBoot((s) => s.boot!.home.find((h) => h.type === type));
const preview = import.meta.env.VITE_TEMPLATE_PREVIEW === 'true';

function Logo() {
  const s = useStore();
  return (
    <Link className="signature" to="/" aria-label={s.storeName + ' home'}>
      <Wordmark clear logoUrl={s.logoUrl} className="house-logo" />
    </Link>
  );
}
function Social() {
  const s = useStore();
  const digits = s.whatsapp.replace(/\D/g, '');
  const whatsapp = digits.length === 10 ? '91' + digits : digits;
  const igUrl = s.instagram ? 'https://instagram.com/' + encodeURIComponent(s.instagram.replace(/^@/, '')) : '';
  const waUrl = whatsapp && whatsapp !== '919999999999' ? 'https://wa.me/' + whatsapp : '';
  if (!igUrl && !waUrl) return null;
  return (
    <div className="share">
      {igUrl && (
        <a title="Instagram" aria-label="Instagram" href={igUrl} target="_blank" rel="noreferrer">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="2" y="2" width="20" height="20" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
          </svg>
        </a>
      )}
      {waUrl && (
        <a title="WhatsApp" aria-label="WhatsApp" href={waUrl} target="_blank" rel="noreferrer">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
          </svg>
        </a>
      )}
    </div>
  );
}
export function BoutiqueHeader() {
  const [open, setOpen] = useState(false);
  const head = useRef<HTMLElement>(null);
  const { pathname, search } = useLocation();
  const bag = useBag(),
    wish = useWish((s) => s.ids.length),
    user = useAuth((s) => s.user);
  useEffect(() => {
    setOpen(false);
  }, [pathname, search]);
  // The header is always visible. Publish its real height so sticky bars and sidebars sit below it.
  useLayoutEffect(() => {
    const el = head.current;
    if (!el) return;
    const root = document.documentElement;
    const sync = () => root.style.setProperty('--header-h', Math.floor(el.getBoundingClientRect().height) + 'px');
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(el, { box: 'border-box' });
    return () => {
      observer.disconnect();
      root.style.removeProperty('--header-h');
    };
  }, []);
  return (
    <>
      <header
        ref={head}
        className="ts ts-head"
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
      >
        <InstagramBar />
        <div className="ts-width mast">
          <button className="hamb" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? <X /> : <Menu />}
          </button>
          <Logo />
          <nav className={open ? 'expanded' : ''} onClick={() => setOpen(false)}>
            <Link to="/shop?sort=new">New Arrivals</Link>
            <CollectionMenu close={() => setOpen(false)} />
            <Link to="/shop">Sarees</Link>
            <Link to="/pages/contact">Contact</Link>
          </nav>
          <div className="actions">
            <span className="store-currency">India (INR ₹)</span>
            <Link aria-label="My account" to={user ? '/account' : '/signin'}>
              <UserRound />
            </Link>

            <Link to="/wishlist" aria-label={'Wishlist (' + wish + ')'}>
              <Heart fill={wish ? '#801527' : 'none'} />
            </Link>
            <button id="bag-icon" aria-label={'Bag (' + bag.count() + ')'} onClick={() => bag.setOpen(true)}>
              <ShoppingCart />
              <b>{bag.count()}</b>
            </button>
          </div>
        </div>
        <StoreSearch />
      </header>
    </>
  );
}
function Campaign({ index }: { index: number }) {
  const d = useSection('hero')?.data || {};
  const link = String(d.ctaLink || '/shop');
  const target = /^\/(?!\/)/.test(link) ? link : '/shop';
  const poster = String(d.poster || '');
  const deals = preview && !index && !poster;
  return (
    <>
      <div className="campaign">
        <Link
          to={index === 1 ? route(4) : index === 2 ? route(2) : deals ? route(5) : target}
          className={'feature slide' + index}
          aria-label={['Shop collection', 'Wedding Wear', 'Festival Wear'][index]}
        >
          {index === 0 && poster ? (
            <img src={poster} alt="Shop the featured collection" />
          ) : deals ? (
            <span className="sample-code">USE CODE: TARUN26</span>
          ) : (
            <div className="campaign-copy">
              <small>{index ? 'Tarun Silks' : String(d.eyebrow || 'Tarun Silks')}</small>
              <strong>{index === 1 ? 'Wedding' : index === 2 ? 'Festive' : String(d.line1 || 'Summer')}</strong>
              <em>{index ? 'Silks' : String(d.line2 || 'Edit')}</em>
              <span>{index ? 'Shop now' : String(d.cta || 'Shop now')}</span>
            </div>
          )}
        </Link>
      </div>
    </>
  );
}
function Arrivals({ best = false }: { best?: boolean }) {
  const [items, setItems] = useState<Card[] | null>(null);
  const [failed, setFailed] = useState(false);
  const section = useSection('new');
  const liveVersion = useLiveVersion();
  useEffect(() => {
    let alive = true;
    const url = best ? '/best-sellers' : '/products?sort=new&limit=8';
    const req = liveVersion > 0 ? get<{ items: Card[] }>(url) : cached<{ items: Card[] }>(url);
    req
      .then((r) => {
        if (alive) {
          setFailed(false);
          setItems(r.items);
        }
      })
      .catch(() => {
        if (alive && liveVersion === 0) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [best, liveVersion]);
  if (failed || items?.length === 0) return best ? null : <ExploreSarees />;
  return (
    <section className="arrivals">
      <h2>
        {best
          ? 'Best Sellers'
          : section?.title === 'New on the loom'
            ? 'New Arrivals'
            : section?.title || 'New Arrivals'}
      </h2>
      {!items ? (
        <p>Loading sarees…</p>
      ) : (
        <div className="fabric-grid">
          {items.map((p) => (
            <ProductCard key={p.id} p={p} />
          ))}
        </div>
      )}
      <Link className="more" to={best ? '/shop' : '/shop?sort=new'}>
        See More
      </Link>
    </section>
  );
}
function Join() {
  const [msg, status] = useState(''),
    [busy, setBusy] = useState(false);
  const s = useStore(),
    section = useSection('newsletter');
  const original = !section || section.title === 'Letters from the loom';
  return (
    <section className="join">
      <h2>{original ? 'Join the ' + s.storeName + ' Family' : section.title}</h2>
      <p>
        {!section || (original && String(section.data.body).startsWith('New weaves, weaver stories'))
          ? 'Subscribe for exclusive offers, styling tips & new collection previews'
          : String(section.data.body || '')}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          if (preview) {
            status('Preview only. No email was sent.');
            return;
          }
          setBusy(true);
          status('');
          try {
            await post('/newsletter', { email: new FormData(form).get('email') });
            form.reset();
            status('Thank you for subscribing!');
          } catch {
            status('Subscription failed. Please try again.');
          } finally {
            setBusy(false);
          }
        }}
      >
        <input
          name="email"
          aria-label="Email address"
          autoComplete="email"
          type="email"
          placeholder="Enter your email address"
          required
        />
        <button disabled={busy}>{busy ? 'Sending…' : 'Subscribe'}</button>
      </form>
      <output aria-live="polite">{msg}</output>
    </section>
  );
}
function RoundRow({ items }: { items: { title: string; to: string; url: string }[] }) {
  const row = useRef<HTMLDivElement>(null);
  const [edges, set] = useState([false, false]);
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const check = () => set([el.scrollLeft > 2, el.scrollLeft + el.clientWidth < el.scrollWidth - 2]);
    const observer = new ResizeObserver(check);
    observer.observe(el);
    el.addEventListener('scroll', check);
    check();
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', check);
    };
  }, [items.length]);
  if (!items.length) return null;
  return (
    <div className="round-bar">
      <div className="rounds" data-count={items.length} ref={row}>
        <Link className="collection-plaque" to="/?section=collections">
          <div>
            <small>✧</small>Shop by<em>Collection</em>
            <span>→</span>
          </div>
        </Link>
        {items.map(({ title, to, url }) => (
          <Link key={to} to={to}>
            <div className="collection-portrait">
              {url ? (
                <Framed url={url} alt="" ratio={125} sizes="(max-width: 760px) 140px, 230px" priority />
              ) : (
                <Weave to={to} />
              )}
            </div>
            {title}
          </Link>
        ))}
      </div>
      {edges.map(
        (show, i) =>
          show && (
            <button
              key={i}
              aria-label={i ? 'Next collections' : 'Previous collections'}
              onClick={() =>
                row.current?.scrollBy({ left: (i ? 1 : -1) * row.current.clientWidth * 0.8, behavior: 'smooth' })
              }
            >
              {i ? <ChevronRight /> : <ChevronLeft />}
            </button>
          ),
      )}
    </div>
  );
}
function Weave({ to }: { to: string }) {
  const handle = to.split('/').pop() || '';
  const palette: Record<string, string> = {
    meenakari: '#096356',
    kanchipattu: '#96204b',
    vintage: '#815029',
    'soft-silks': '#714b91',
    'semi-silks': '#244c85',
    'red-wedding-traditional': '#b41623',
    'muhurtham-off-white-combinations': '#f5e6c9',
  };
  return (
    <div
      aria-hidden="true"
      className={'silk-cover silk-' + handle}
      style={{ backgroundColor: palette[handle] || '#721831' }}
    >
      <div />
    </div>
  );
}
export default function Boutique() {
  const { search } = useLocation();
  const photos = useSection('collections');
  const hero = useSection('hero'),
    arrivals = useSection('new');
  const { items } = useCollectionLinks();
  const store = useBoot((s) => s.boot!);
  useSeo('Tarun Silks | Sarees for every occasion');
  useEffect(() => {
    if (new URLSearchParams(search).get('section') === 'collections') {
      const t = setTimeout(() => document.getElementById('collection-guide')?.scrollIntoView(), 80);
      return () => clearTimeout(t);
    } else window.scrollTo(0, 0);
  }, [search]);
  const [paused, setPaused] = useState(false);
  const { cards, enabled, seconds } = readBenefits(useSection('benefits')?.data);
  const services = cards.filter((c) => !c.hidden && c.title.trim() && (!c.codOnly || store.cod.enabled));
  return (
    <div className="ts ts-home">
      <h1 className="sr-only">Tarun Silks sarees</h1>
      {(
        store.store.layout ?? [
          'Collections',
          'Banner',
          'Gallery',
          'Benefits',
          'New arrivals',
          'Best sellers',
          'Community',
          'Newsletter',
        ]
      ).map((key) => {
        switch (key) {
          case 'Collections':
            return <RoundRow key={key} items={items} />;
          case 'Banner':
            return (
              <CampaignSlider
                key={key}
                fallbackCount={hero && (hero.data.poster || hero.data.line1 || preview) ? 3 : stories.length}
                fallback={(index) =>
                  hero && (hero.data.poster || hero.data.line1 || preview) ? (
                    <Campaign key={index} index={index} />
                  ) : (
                    <SilkEditorial key={index} index={index} items={items} />
                  )
                }
              />
            );
          case 'Gallery':
            return (
              items.length > 0 && (
                <OccasionGallery
                  key={key}
                  items={items}
                  title={
                    photos?.title && photos.title !== 'Eight looms. One obsession.' ? photos.title : 'The Silk Edit'
                  }
                />
              )
            );
          case 'Benefits':
            return (
              enabled &&
              services.length > 0 && (
                <section key={key} className="benefit-band" aria-label="Store benefits" data-paused={paused}>
                  <button
                    type="button"
                    aria-label={paused ? 'Resume scrolling benefits' : 'Pause scrolling benefits'}
                    onClick={() => setPaused((v) => !v)}
                  >
                    {paused ? <Play size={15} /> : <Pause size={15} />}
                  </button>
                  <div className="benefit-window">
                    <div
                      className="benefit-track"
                      style={{ animationDuration: seconds * Math.max(1, services.length / 5) + 's' }}
                    >
                      {[0, 1].map((copy) => (
                        <div className="benefit-set" key={copy} aria-hidden={copy === 1}>
                          {services.map((card, i) => {
                            const Icon = icons[card.icon];
                            const content = (
                              <>
                                <Icon aria-hidden="true" strokeWidth={1.35} />
                                <span>
                                  <strong>{card.title}</strong>
                                  {detail(card, store)}
                                </span>
                              </>
                            );
                            return (
                              <div key={i}>
                                {card.link && validLink(card.link) ? (
                                  <Link to={card.link} tabIndex={copy ? -1 : 0}>
                                    {content}
                                  </Link>
                                ) : (
                                  <span className="benefit-text">{content}</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              )
            );
          default:
            return (
              <div className="ts-width" key={key}>
                {key === 'Best sellers' ? (
                  <Arrivals best />
                ) : key === 'Community' ? (
                  <Community />
                ) : key === 'Newsletter' ? (
                  <Join />
                ) : arrivals ? (
                  <Arrivals />
                ) : (
                  <ExploreSarees />
                )}
              </div>
            );
        }
      })}
    </div>
  );
}
export function BoutiqueFooter() {
  const { items } = useCollectionLinks();
  const s = useStore();

  const digits = s.whatsapp.replace(/\D/g, '');
  const whatsapp = digits.length === 10 ? '91' + digits : digits;
  return (
    <footer className="ts ts-foot">
      <div className="columns">
        <section className="brand">
          <Logo />
          <p>
            <strong>{s.storeName}</strong> brings together sarees for every occasion, from light cottons for work to
            rich silk drapes for weddings and festivals.
          </p>
          <Social />
        </section>
        <section>
          <h3>Company</h3>
          <Link to="/">Home</Link>
          <Link to="/pages/about">About Us</Link>
          <Link to="/shop">Shop &amp; Pricing</Link>
          <Link to="/pages/contact">Contact Us</Link>
          <Link to="/journal">Our Blogs</Link>
        </section>
        <section>
          <h3>Shop</h3>
          {items.map((item) => (
            <Link key={item.to} to={item.to}>
              {item.title}
            </Link>
          ))}
        </section>
        <section>
          <h3>Policies</h3>
          {[
            ['privacy', 'Privacy Policy'],
            ['terms', 'Terms of Service'],
            ['returns', 'Return & Exchange Policy'],
            ['refunds', 'Cancellation Policy'],
            ['shipping', 'Shipping Policy'],
            ['saree-care', 'Saree Care Guide'],
            ['faq', 'FAQ'],
          ].map(([k, t]) => (
            <Link key={k} to={'/pages/' + k}>
              {t}
            </Link>
          ))}
          <Link to="/track">Track Order</Link>
        </section>
      </div>
      <div className="store-credit">
        © {new Date().getFullYear()} {s.storeName}
      </div>
      <div className="text-center">
        <Install />
      </div>
    </footer>
  );
}
export function CustomerReviews() {
  const [rows, setRows] = useState<
    { title?: string | null; body: string; rating: number; slug: string; name: string; customerName?: string; photos?: string[] }[] | null
  >(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    cached<{ items: NonNullable<typeof rows> }>('/reviews')
      .then((r) => setRows(r.items))
      .catch(() => setError(true));
  }, []);
  useSeo('Customer reviews');
  return (
    <section className="page-x py-16">
      <h1 className="font-serif text-4xl">Customer reviews</h1>
      {error
        ? 'Could not load reviews.'
        : !rows
          ? 'Loading…'
          : !rows.length
            ? 'No published reviews yet.'
            : rows.map((r, i) => (
                <article key={i} className="border-b py-6">
                  <Link className="underline" to={'/products/' + r.slug}>
                    {r.name}
                  </Link>
                  <p>{'★'.repeat(r.rating)}</p>
                  {r.title && <p className="mt-1 font-medium">{r.title}</p>}
                  <p className="mt-1">{r.body}</p>
                  {r.photos && r.photos.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {r.photos.map((ph) => (
                        <a key={ph} href={variant(ph, 'main')} target="_blank" rel="noreferrer" aria-label="Open review photo">
                          <img src={variant(ph, 'thumb')} alt="" className="h-24 w-20 rounded-lg border border-line object-cover" loading="lazy" />
                        </a>
                      ))}
                    </div>
                  )}
                  {r.customerName && <p className="mt-2 text-xs text-muted">{r.customerName} · verified buyer</p>}
                </article>
              ))}
    </section>
  );
}
