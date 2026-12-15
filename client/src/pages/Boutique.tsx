import CampaignSlider from '@/components/CampaignSlider';
import { useRef, useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  Search,
  Heart,
  ShoppingCart,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Truck,
  Repeat2,
  Headset,
  ThumbsUp,
  MessageCircle,
  UserRound,
} from 'lucide-react';
import { useBag, useBoot, useAuth, useUI, useWish } from '@/store';
import { cached, post } from '@/lib/api';
import { inr, pctOff } from '@/lib/format';
import { useSeo } from '@/lib/hooks';
import type { Card } from '@/lib/types';
import { Framed } from '@/components/ui';
import './boutique.css';

const occasions = ['office', 'everyday', 'festive', 'party', 'wedding'];
const labels = ['Office Wear', 'Casual Wear', 'Festival Wear', 'Party Wear', 'Wedding Wear', 'Summer Sale'];
const route = (i: number) => (i === 5 ? '/shop?sale=1' : '/shop?occasion=' + occasions[i]);
const useStore = () => useBoot((s) => s.boot!.store);
const useSection = (type: string) => useBoot((s) => s.boot!.home.find((h) => h.type === type));
const preview = import.meta.env.VITE_TEMPLATE_PREVIEW === 'true';

function Logo() {
  const s = useStore();
  return (
    <Link className="signature" to="/" aria-label={s.storeName + ' home'}>
      {s.logoUrl ? (
        <img src={s.logoUrl} alt={s.storeName} />
      ) : s.storeName === 'Tarun Silks' ? (
        <>
          Tarun<small>SILKS</small>
        </>
      ) : (
        s.storeName
      )}
    </Link>
  );
}
function Social({ rail = false }: { rail?: boolean }) {
  const s = useStore();
  const url = encodeURIComponent(location.origin + '/');
  const links = rail
    ? [
        ['Facebook', 'f', s.facebook || 'https://www.facebook.com/sharer/sharer.php?u=' + url],
        [
          'Instagram',
          '◎',
          s.instagram ? 'https://instagram.com/' + encodeURIComponent(s.instagram.replace(/^@/, '')) : '',
        ],
        ['YouTube', '▶', s.youtube],
      ]
    : [
        ['Facebook', 'f', 'https://www.facebook.com/sharer/sharer.php?u=' + url],
        ['X', '𝕏', 'https://twitter.com/intent/tweet?url=' + url],
        ['Pinterest', 'ⓟ', 'https://pinterest.com/pin/create/button/?url=' + url],
        ['LinkedIn', 'in', 'https://www.linkedin.com/sharing/share-offsite/?url=' + url],
        ['Telegram', '➤', 'https://t.me/share/url?url=' + url],
      ];
  return (
    <div className={rail ? 'rail' : 'share'}>
      {links.map(
        ([name, icon, href]) =>
          /^https?:\/\//i.test(href) && (
            <a
              key={name}
              title={(rail ? '' : 'Share on ') + name}
              aria-label={(rail ? '' : 'Share on ') + name}
              href={href}
              target="_blank"
              rel="noreferrer"
            >
              {icon}
            </a>
          ),
      )}
    </div>
  );
}
export function BoutiqueHeader() {
  const gallery = useSection('collections');
  const [open, setOpen] = useState(false);
  const { pathname, search } = useLocation();
  const bag = useBag(),
    wish = useWish((s) => s.ids.length),
    user = useAuth((s) => s.user);
  useEffect(() => {
    setOpen(false);
  }, [pathname, search]);
  return (
    <header
      className="ts ts-head"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <div className="ts-width mast">
        <button className="hamb" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
        <Logo />
        <nav className={open ? 'expanded' : ''} onClick={() => setOpen(false)}>
          <Link to="/">Home</Link>
          <Link to="/shop">Shop</Link>
          <Link to="/reviews">Reviews</Link>
          <Link to={gallery ? '/?section=collections' : '/shop'}>Collections</Link>
          <Link to="/pages/about">About Us</Link>
          <Link to="/pages/contact">Contact Us</Link>
        </nav>
        <div className="actions">
          <Link aria-label="My account" to={user ? '/account' : '/signin'}>
            <span>My Account</span>
            <UserRound />
          </Link>
          <button aria-label="Search" onClick={() => useUI.getState().setSearch(true)}>
            <Search />
          </button>
          <Link to="/wishlist" aria-label={'Wishlist (' + wish + ')'}>
            <Heart fill={wish ? '#801527' : 'none'} />
          </Link>
          <button id="bag-icon" aria-label={'Bag (' + bag.count() + ')'} onClick={() => bag.setOpen(true)}>
            <ShoppingCart />
            <b>{bag.count()}</b>
            <span>{inr(bag.items.reduce((a, x) => a + x.price * x.qty, 0))}</span>
          </button>
        </div>
      </div>
    </header>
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
function Arrivals() {
  const [items, setItems] = useState<Card[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const section = useSection('new');
  useEffect(() => {
    let alive = true;
    setFailed(false);
    cached<{ items: Card[] }>('/products?sort=new&limit=8')
      .then((r) => {
        if (alive) setItems(r.items);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);
  return (
    <section className="arrivals">
      <h2>{section?.title === 'New on the loom' ? 'New Arrivals' : section?.title || 'New Arrivals'}</h2>
      {failed ? (
        <button onClick={() => retry(attempt + 1)}>Reload products</button>
      ) : !items ? (
        <p>Loading sarees…</p>
      ) : !items.length ? (
        <p>New sarees are coming soon.</p>
      ) : (
        <div className="merch">
          {items.map((p) => {
            const off = pctOff(p.price, p.mrp);
            return (
              <Link key={p.id} to={'/products/' + p.slug}>
                <Framed url={p.images[0]?.url} alt={p.name} ratio={150} />
                {(p.soldOut || off > 0) && <b>{p.soldOut ? 'Sold out' : '−' + off + '%'}</b>}
                <strong>{p.name}</strong>
                <small>{p.fabric}</small>
                <span>
                  {off > 0 && <del>{inr(p.mrp)}</del>} {inr(p.price)}
                </span>
              </Link>
            );
          })}
        </div>
      )}
      <Link className="more" to="/shop?sort=new">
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
  if (!section) return null;
  const original = section.title === 'Letters from the loom';
  return (
    <section className="join">
      <h2>{original ? 'Join the ' + s.storeName + ' Family' : section.title}</h2>
      <p>
        {original && String(section.data.body).startsWith('New weaves, weaver stories')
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
function Wreath({ index }: { index: number }) {
  return (
    <svg className="wreath" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="43" stroke="#c69758" strokeWidth=".85" fill="none" />
      <circle cx="60" cy="60" r="49" stroke="#8a3040" strokeWidth=".9" fill="none" />
      <g transform={'rotate(' + [20, 190, 325, 150, 350, 200][index % 6] + ' 60 60)'}>
        {[-1, 1].map((side) => (
          <g key={side} transform={'translate(60 60) scale(' + side + ' 1)'}>
            <path d="M0 49 A49 49 0 0 1 -47 -14" stroke="#7d2036" strokeWidth="1.35" fill="none" />
            {[6, 22, 38, 54, 70, 86, 102].map((a) => (
              <g key={a} transform={'rotate(' + a + ') translate(0 49)'}>
                <path d="M0 0 Q-3 8 -12 7 Q-8 1 0 0" fill="#86253a" />
                <path d="M-4 0 Q-8 -6 -15 -4 Q-11 0 -4 0" fill="#b47d46" />
                <circle cx="-3" cy="6.5" r="1.15" fill="#be9259" />
              </g>
            ))}
          </g>
        ))}
        <path d="M60 104l4 5-4 6-4-6z" fill="#ad783d" stroke="white" />
      </g>
    </svg>
  );
}
function RoundRow({ items }: { items: { title: string; to: string; url: string; index: number }[] }) {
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
        {items.map(({ title, to, url, index }, i) => (
          <Link key={to} to={to}>
            <div className="medallion">
              <Wreath index={i} />
              <div className="portrait">
                {url ? (
                  <Framed url={url} alt="" ratio={100} sizes="160px" priority />
                ) : index === 2 ? (
                  <div className="festival-photo" />
                ) : index === 5 ? (
                  <span>
                    Summer
                    <br />
                    Sale
                  </span>
                ) : index >= 0 ? (
                  <div
                    className="model"
                    style={{
                      backgroundPosition: (([785, 453, 1113, 1113, 1443][index] - 100) * 100) / 1490 + '% 47.5%',
                    }}
                  />
                ) : (
                  <Weave to={to} />
                )}
              </div>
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
function useCollectionLinks() {
  const photos = useSection('collections');
  const image = (i: number) => String(photos?.data['photo' + i] || '');
  const all = useBoot((s) => s.boot!.collections);
  const picked = photos?.data.circleKeys;
  const keys: string[] = Array.isArray(picked) ? picked : labels.map((_, i) => '@' + i);
  const items = keys.flatMap((key) => {
    const index = labels.findIndex((_, i) => '@' + i === key);
    if (index >= 0) return [{ index, title: labels[index], to: route(index), url: image(index) }];
    const c = all.find((c) => c.id === key);
    return c
      ? [
          {
            index: -1,
            title: c.title,
            to: (c.isEditorial ? '/edits/' : '/collections/') + c.handle,
            url: c.image || '',
          },
        ]
      : [];
  });
  return { items, picked, image };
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
  const { items, picked, image } = useCollectionLinks();
  const threshold = useBoot((s) => s.boot!.shipping.freeShippingAbove);
  useSeo('Tarun Silks | Sarees for every occasion');
  useEffect(() => {
    if (new URLSearchParams(search).get('section') === 'collections') {
      const t = setTimeout(() => document.getElementById('looks')?.scrollIntoView(), 80);
      return () => clearTimeout(t);
    } else window.scrollTo(0, 0);
  }, [search]);
  const services = [
    [ShieldCheck, 'Secure Checkout', 'Secure payment options'],
    [Truck, 'Free Shipping', threshold ? 'On orders above ' + inr(threshold) : 'On all orders'],
    [Repeat2, 'Easy Returns', 'View our returns policy'],
    [Headset, 'Customer Support', 'Get in touch with our team'],
  ] as const;
  return (
    <div className="ts ts-home">
      <div className="ts-width">
        <h1 className="sr-only">Tarun Silks sarees</h1>
        <RoundRow items={items} />
        <CampaignSlider fallback={hero ? (index) => <Campaign key={index} index={index} /> : null} />
        <div className="ribbon">
          <Link aria-label="Summer Sale" to={route(5)} />
          <i>T</i>
          <Link aria-label="New arrivals" to="/shop?sort=new" />
        </div>

        <div className="perks">
          {services.map(([Icon, title, body], i) => (
            <Link key={title} to={'/pages/' + ['faq', 'shipping', 'returns', 'contact'][i]}>
              <Icon />
              <strong>{title}</strong>
              <p>{body}</p>
            </Link>
          ))}
        </div>
        {arrivals && <Arrivals />}
        {photos && (
          <section id="looks">
            <strong>Our Collections</strong>
            <h2>
              {photos.title && photos.title !== 'Eight looms. One obsession.'
                ? photos.title
                : 'Explore All Collections'}
            </h2>
            <div>
              {Array.isArray(picked)
                ? items.map((item) => (
                    <Link key={item.to} to={item.to} className="custom" style={{ backgroundColor: '#651427' }}>
                      {item.url ? (
                        <Framed url={item.url} alt="" ratio={153} />
                      ) : item.index === 2 ? (
                        <div className="festival-card" />
                      ) : item.index >= 0 && item.index !== 5 ? (
                        <div
                          className="model"
                          style={{
                            backgroundPosition:
                              (([785, 453, 1113, 1113, 1443][item.index] - 149) * 100) / 1392 + '% 88%',
                          }}
                        />
                      ) : (
                        <Weave to={item.to} />
                      )}
                      <span>{item.title}</span>
                    </Link>
                  ))
                : [1, 0, 3, 4].map((v, i) => (
                    <Link
                      key={v}
                      className={image(v) ? 'custom' : ''}
                      aria-label={labels[v]}
                      to={route(v)}
                      style={{ backgroundPosition: ([300, 630, 959, 1289][i] * 100) / 1382 + '% 95.78%' }}
                    >
                      {image(v) ? (
                        <>
                          <img src={image(v)} alt="" />
                          <span>{labels[v]}</span>
                        </>
                      ) : (
                        v === 4 && <span>Wedding</span>
                      )}
                    </Link>
                  ))}
            </div>
          </section>
        )}
        <Join />
      </div>
      <Social rail />
    </div>
  );
}
export function BoutiqueFooter() {
  const { items } = useCollectionLinks();
  const s = useStore();
  const [liked, setLiked] = useState(() => localStorage.getItem('ts-like') === '1');
  const whatsapp = s.whatsapp.replace(/\D/g, '');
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
          <h3>Our Blogs</h3>
          <Link to="/">Home</Link>
          <Link to="/pages/about">About Us</Link>
          <Link to="/shop">Shop Now</Link>
          <Link to="/pages/contact">Contact Us</Link>
          <Link to="/journal">Our Blogs</Link>
        </section>
        <section>
          <h3>Our Collections</h3>
          {items.map((item) => (
            <Link key={item.to} to={item.to}>
              {item.title}
            </Link>
          ))}
        </section>
        <section>
          <h3>Important Links</h3>
          {[
            ['privacy', 'Privacy Policy'],
            ['terms', 'Terms & Conditions'],
            ['returns', 'Returns & Refunds'],
            ['faq', 'Cancellation & FAQ'],
            ['shipping', 'Shipping Policy'],
          ].map(([k, t]) => (
            <Link key={k} to={'/pages/' + k}>
              {t}
            </Link>
          ))}
          <Link to="/track">Track Order</Link>
        </section>
      </div>
      <a
        className="chat"
        aria-label="Contact Tarun Silks"
        href={whatsapp && whatsapp !== '919999999999' ? 'https://wa.me/' + whatsapp : 'mailto:' + s.email}
      >
        <MessageCircle />
      </a>
      <div className="appreciate">
        <button
          aria-label="Like Tarun Silks"
          aria-pressed={liked}
          onClick={() => {
            setLiked(!liked);
            localStorage.setItem('ts-like', liked ? '0' : '1');
          }}
        >
          <ThumbsUp />
        </button>
        <h2>{liked ? 'Thank you!' : s.storeName}</h2>
      </div>
    </footer>
  );
}
export function CustomerReviews() {
  const [rows, setRows] = useState<{ body: string; rating: number; slug: string; name: string }[] | null>(null);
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
                  <p>{r.body}</p>
                </article>
              ))}
    </section>
  );
}
