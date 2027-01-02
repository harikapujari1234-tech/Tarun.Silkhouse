import { AnimatePresence, motion } from 'framer-motion';
import { Check, Share2, Star, Truck, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PaymentTerms } from '@/components/CardBuy';
import { SareeOffers, SareeOfferStrip } from '@/components/Offers';
import { CatalogueSaree, SareePhotos, SareeFacts } from './SareeShowcase';
import { designs, designSlug } from '@/lib/meenaDesigns';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Draw, Kalga } from '@/components/Ornaments';
import { flyToBag, ProductCard, WishHeart } from '@/components/ProductCard';
import { EASE, Empty, RichText, Sheet, Spinner } from '@/components/ui';
import { ApiError, cached, get, post } from '@/lib/api';
import { useLiveVersion } from '@/lib/live';
import { track } from '@/lib/analytics';
import { dateIN, inr, occasionLabel, pctOff } from '@/lib/format';
import { useSeo } from '@/lib/hooks';
import { variant } from '@/lib/image';
import type { Card, Product as P, Review, Stitching } from '@/lib/types';
import { useBag, useRecent, useUI } from '@/store';

type Data = { product: P; related: Card[]; completeTheLook: Card[]; reviews: Review[]; rating: { avg: number | null; count: number } };

function StitchForm({ value, onChange }: { value: Stitching | undefined; onChange: (s: Stitching) => void }) {
  const [v, setV] = useState<Partial<Stitching>>(value ?? {});
  const fields: [keyof Stitching, string][] = [
    ['bust', 'Bust'],
    ['waist', 'Waist'],
    ['shoulder', 'Shoulder'],
    ['sleeveLength', 'Sleeve length'],
    ['blouseLength', 'Blouse length'],
    ['neckFront', 'Front neck depth'],
    ['neckBack', 'Back neck depth'],
  ];
  const ok = fields.slice(0, 5).every(([k]) => typeof v[k] === 'number' && (v[k] as number) > 0);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onChange(v as Stitching);
      }}
    >
      <p className="mb-4 text-[14px] text-muted">All measurements in inches. Our tailor will WhatsApp you to confirm before cutting.</p>
      <div className="grid grid-cols-2 gap-3">
        {fields.map(([k, l], i) => (
          <label key={k}>
            <span className="label">
              {l}
              {i < 5 ? '' : ' (optional)'}
            </span>
            <input className="field" inputMode="decimal" value={(v[k] as number | undefined) ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value ? Number(e.target.value.replace(/[^\d.]/g, '')) : undefined })} required={i < 5} />
          </label>
        ))}
      </div>
      <label className="mt-3 block">
        <span className="label">Notes for the tailor</span>
        <textarea className="field" rows={2} maxLength={400} value={v.notes ?? ''} onChange={(e) => setV({ ...v, notes: e.target.value })} placeholder="e.g. princess cut, padded, back hooks" />
      </label>
      <button className="btn-primary mt-5 w-full" disabled={!ok}>
        Save measurements
      </button>
    </form>
  );
}

function PincodeCheck() {
  const [pin, setPin] = useState(() => localStorage.getItem('ts-pin') ?? '');
  const [res, setRes] = useState<{ city?: string; days: number; eta: string; cod: boolean } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const check = async (p = pin) => {
    if (!/^[1-9]\d{5}$/.test(p)) return setErr('Enter a 6-digit pincode');
    setBusy(true);
    setErr(null);
    try {
      const r = await get<{ city?: string; days: number; eta: string; cod: boolean }>(`/pincode/${p}`);
      setRes(r);
      localStorage.setItem('ts-pin', p);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (pin.length === 6) void check(pin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="rounded-card border border-line p-4">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void check();
        }}
      >
        <label className="sr-only" htmlFor="pin">
          Pincode
        </label>
        <input id="pin" className="field" inputMode="numeric" maxLength={6} placeholder="Delivery pincode" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} autoComplete="postal-code" />
        <button className="btn-ghost min-h-[48px] px-5" disabled={busy}>
          {busy ? <Spinner /> : 'Check'}
        </button>
      </form>
      {err && <p className="mt-2 text-[14px] text-danger">{err}</p>}
      {res && (
        <ul className="mt-3 space-y-1.5 text-[14px]">
          <li className="flex items-center gap-2">
            <Truck size={16} className="text-sage" /> Prepaid delivery in 2–3 days
            {res.city ? ` to ${res.city}` : ''}
          </li>
          <li className="flex items-center gap-2">
            <Check size={16} className={res.cod ? 'text-sage' : 'text-muted'} /> {res.cod ? 'Cash on delivery available' : 'Prepaid only for this pincode'}
          </li>
        </ul>
      )}
    </div>
  );
}

function NotifyMe({ productId, colourId }: { productId: string; colourId: string }) {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const [sending, setSending] = useState(false);
  const notify = useUI(s => s.toast);
  if (done) return <p className="text-[15px] text-sage">We will email you the moment it is back.</p>;
  return (
    <form
      className="flex gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (sending) return;
        setSending(true);
        try {
          await post('/stock-alerts', { productId, colourId, email });
          setDone(true);
        } catch {
          notify('Could not save your stock alert. Please try again.', 'error');
        } finally { setSending(false); }
      }}
    >
      <input type="email" required className="field" placeholder="Email me when it is back" value={email} onChange={(e) => setEmail(e.target.value)} />
      <button className="btn-primary" disabled={sending}>{sending ? 'Saving…' : 'Notify me'}</button>
    </form>
  );
}

function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} className={i <= Math.round(value) ? 'fill-gold text-gold' : 'text-line'} />
      ))}
    </span>
  );
}

function Recent({ exclude }: { exclude: string }) {
  const all = useRecent((s) => s.ids);
  const key = useMemo(() => all.filter((x) => x !== exclude).slice(0, 4).join(','), [all, exclude]);
  const [items, setItems] = useState<Card[]>([]);
  useEffect(() => {
    if (!key) return;
    get<{ items: Card[] }>(`/products/by-ids?ids=${key}`).then((r) => setItems(r.items)).catch(() => {});
  }, [key]);
  if (!items.length) return null;
  return (
    <section className="page-x py-16">
      <h2 className="mb-8 font-serif text-d-4">Recently viewed</h2>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6">
        {items.map((p) => (
          <ProductCard key={p.id} p={p} />
        ))}
      </div>
    </section>
  );
}

export default function Product() {
  const { slug = '' } = useParams();
  return <ProductDetail key={slug} slug={slug}/>;
}

function ProductDetail({slug}:{slug:string}) {
  const [params] = useSearchParams();
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [colourId, setColourId] = useState<string | null>(params.get('colour'));
  const [fallPico, setFallPico] = useState(false);
  const [stitch, setStitch] = useState<Stitching | undefined>();
  const [stitchOpen, setStitchOpen] = useState(false);
  const [reviewPhoto, setReviewPhoto] = useState<string | null>(null);
  const addRef = useRef<HTMLDivElement>(null);
  const add = useBag((s) => s.add);
  const openBag = useBag((s) => s.setOpen);
  const toast = useUI((s) => s.toast);
  const pushRecent = useRecent((s) => s.push);
  const nav = useNavigate();

  const liveVersion = useLiveVersion();
  const lastSlug = useRef<string | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    const sameSlug = slug === lastSlug.current && liveVersion > 0;
    lastSlug.current = slug;
    if (!sameSlug) {
      setD(null);
      setErr(null);
    }
    const req = sameSlug ? get<Data>(`/products/${slug}`) : cached<Data>(`/products/${slug}`, 20_000);
    req
      .then((r) => {
        if (!alive) return;
        setD(r);
        if (!sameSlug) {
          pushRecent(r.product.id);
          track('view_item', { value: r.product.price / 100, items: [{ item_id: r.product.id, item_name: r.product.name }] });
        }
        setColourId((c) => (c && r.product.colours.some((x) => x.id === c) ? c : (r.product.colours.find((x) => x.inStock) ?? r.product.colours[0])?.id ?? null));
      })
      .catch((e) => alive && !sameSlug && setErr(e instanceof ApiError && e.status === 404 ? 'not-found' : (e as Error).message));
    return () => {
      alive = false;
    };
  }, [slug, pushRecent, liveVersion]);

  const p = d?.product;
  const design = params.get('catalogue') === '1' ? designs.find(d=>designSlug(d)===slug) : undefined;
  useSeo(p ? p.seoTitle || `${p.name} — ${p.fabric} saree` : design ? design[1]+" Meenakari | Tarun Silks" : undefined, p?.seoDescription ?? undefined);
  const colour = p?.colours.find((c) => c.id === colourId) ?? p?.colours[0];
  const images = useMemo(() => {
    if (!p) return [];
    const mine = p.images.filter((i) => i.colourId === colour?.id);
    const shared = p.images.filter((i) => !i.colourId);
    const list = [...mine, ...shared];
    return list.length ? list : p.images;
  }, [p, colour?.id]);

  if (design && err) return <CatalogueSaree key={slug} design={design} />;
  if (err === 'not-found') return <Empty title="This saree has found its home" body="It may have sold out or been removed. Here are others you might love." action={<Link to="/shop" className="btn-primary">Browse sarees</Link>} />;
  if (err) return <Empty title="Could not load this saree" body={err} action={<button className="btn-primary" onClick={() => location.reload()}>Try again</button>} />;
  if (!p || !colour)
    return (
      <div className="page-x grid gap-8 py-8 lg:grid-cols-12">
        <div className="frame skeleton rounded-card lg:col-span-7" />
        <div className="space-y-4 lg:col-span-5">
          <div className="skeleton h-10 w-2/3 rounded" />
          <div className="skeleton h-6 w-1/3 rounded" />
          <div className="skeleton h-32 rounded" />
        </div>
      </div>
    );

  const price = p.price + (colour.priceDelta ?? 0);
  const mrp = p.mrp + (colour.priceDelta ?? 0);
  const services = (fallPico ? p.falloPicoPrice : 0) + (stitch ? p.stitchingPrice : 0);
  const off = pctOff(price, mrp);
  const unconfirmedLength = /confirm length and blouse/i.test(p.lengthInfo);
  const pageUrl = typeof location !== 'undefined' ? location.href : '';

  const addToBag = (buyNow = false) => {
    if (!colour.inStock) return;
    add({ productId: p.id, colourId: colour.id, name: p.name, slug: p.slug, colourName: colour.name, image: images[0]?.url ?? null, price: price + services, options: { fallPico: fallPico || undefined, stitching: stitch } });
    flyToBag(addRef.current?.querySelector('img') ?? null, images[0]?.url ?? null);
    track('add_to_cart', { value: (price + services) / 100, items: [{ item_id: p.id, item_name: p.name, item_variant: colour.name }] });
    if (buyNow) {
      nav('/checkout');
      return;
    }
    openBag(true);
    toast(`${p.name} added to your bag`);
  };

  const share = async () => {
    const data = { title: p.name, text: `${p.name} — ${inr(price)} at Tarun Silks`, url: pageUrl };
    if (navigator.share) await navigator.share(data).catch(() => {});
    else {
      await navigator.clipboard.writeText(pageUrl).catch(() => {});
      toast('Link copied');
    }
  };

  return (
    <div className="pb-28 md:pb-0">
      <div className="page-x grid gap-8 py-4 md:py-8 lg:grid-cols-12 lg:gap-12">
        {/* ------------- gallery */}
        <div className="lg:col-span-12" ref={addRef}>
          <SareePhotos key={colour.id} photos={images} />
        </div>
        <div className="lg:col-span-7 lg:row-start-2 textile-live-facts">
          <SareeFacts facts={[
            ['Fabric',p.fabric],['Colour',colour.name],['Weave',p.weave],['Work',p.work],
            ['Border',p.border],['Pallu',p.pallu],['Origin',p.origin],['Length',unconfirmedLength ? null : p.lengthInfo],
            ['Blouse piece',p.blouseIncluded ? 'Unstitched piece included' : unconfirmedLength ? null : 'Not included'],
            ['Occasion',p.occasions.map(o=>occasionLabel[o]??o).join(', ')],
          ]}/>
          <RichText html={p.description} className="mt-6 leading-relaxed" />
          <details><summary>Care &amp; storage</summary>{p.care ? <RichText html={p.care}/> : <p>Confirm cleaning instructions with the store before washing.</p>}<p><Link to="/pages/saree-care">Saree care guide ↗</Link></p></details>
          <details><summary>Shipping &amp; returns</summary><p><Link to="/pages/shipping">Shipping policy ↗</Link> · <Link to="/pages/returns">Returns policy ↗</Link></p></details>
        </div>
        {/* ------------- buy box */}
        <div className="lg:col-span-5 row-start-2 lg:col-start-8">
          <div className="lg:sticky lg:top-[calc(var(--header-h)+24px)]">
            <nav className="mb-3 text-[13px] text-muted" aria-label="Breadcrumb">
              <Link to="/shop">Shop</Link> <span aria-hidden>/</span> <Link to={`/shop?fabric=${encodeURIComponent(p.fabric)}`}>{p.fabric}</Link>
            </nav>
            <div className="flex items-start justify-between gap-4">
              <h1 className="font-serif text-[clamp(2.6rem,4.6vw,4.25rem)] leading-[0.95] tracking-[-0.015em]">
                {p.name.split(' ').length > 1 ? (
                  <>
                    {p.name.split(' ').slice(0, -1).join(' ')}
                    <br />
                    <span className="italic text-maroon dark:text-gold">{p.name.split(' ').slice(-1)}</span>
                  </>
                ) : (
                  p.name
                )}
              </h1>
              <WishHeart id={p.id} className="mt-1 shrink-0 border border-line" />
            </div>
            {d.rating.count > 0 && (
              <a href="#reviews" className="mt-2 inline-flex items-center gap-2 text-[14px] text-muted">
                <Stars value={d.rating.avg ?? 0} /> {d.rating.avg} · {d.rating.count} reviews
              </a>
            )}
            <div className="mt-4 flex items-baseline gap-3">
              <span className="font-serif text-[2.6rem] leading-none">{inr(price)}</span>
              {off > 0 && (
                <>
                  <s className="text-muted">{inr(mrp)}</s>
                  <span className="text-[14px] font-medium text-sage">{off}% off</span>
                </>
              )}
            </div>
            <p className="text-[13px] text-muted">Inclusive of all taxes</p>

            <div className="mt-6">
              <p className="mb-2 text-[14px]">
                Colour: <strong>{colour.name}</strong>
              </p>
              <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Colour">
                {p.colours.map((c) => (
                  <button
                    key={c.id}
                    role="radio"
                    aria-checked={c.id === colour.id}
                    aria-label={`${c.name}${c.inStock ? '' : ' (sold out)'}`}
                    onClick={() => setColourId(c.id)}
                    className={`relative h-11 w-11 rounded-full border-2 transition-transform ${c.id === colour.id ? 'scale-110 border-ink' : 'border-transparent'}`}
                  >
                    <span className="absolute left-1 top-1 h-[calc(100%-8px)] w-[calc(100%-8px)] rounded-full border border-ink/10" style={{ background: c.hex }} />
                    {!c.inStock && <span className="absolute left-1/2 top-1/2 h-px w-8 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-ink" />}
                  </button>
                ))}
              </div>
              {colour.inStock && colour.stock != null && colour.stock <= 3 && <p className="mt-3 text-[14px] text-maroon">Only {colour.stock} left in this colour — handloom pieces are not restocked often.</p>}
            </div>

            {p.specs?.badge&&<span className="chip">{p.specs.badge}</span>}
            {p.specs&&<dl className="mt-4">{Object.entries({width:'Width',weight:'Weight',zari:'Zari',blouseLength:'Blouse length'}).map(([k,v])=>p.specs?.[k]&&<div className="flex justify-between border-b py-2" key={k}><dt>{v}</dt><dd>{p.specs[k]}</dd></div>)}</dl>}
            {p.specs?.video&&<video className="mt-4 w-full" controls playsInline preload="none" src={p.specs.video}/>}
            {p.lengthInfo && !unconfirmedLength && <p className="mt-6 rounded-xl bg-blush px-4 py-3 text-[14px]">{p.lengthInfo}</p>}

            {(p.falloPicoPrice > 0 || p.stitchingPrice > 0) && (
              <div className="mt-4 space-y-2">
                {p.falloPicoPrice > 0 && (
                  <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-line px-4">
                    <span className="flex items-center gap-3">
                      <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--maroon))]" checked={fallPico} onChange={(e) => setFallPico(e.target.checked)} />
                      Add fall &amp; pico
                    </span>
                    <span className="text-[14px] text-muted">+{inr(p.falloPicoPrice)}</span>
                  </label>
                )}
                {p.stitchingPrice > 0 && (
                  <div className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-line px-4">
                    <label className="flex cursor-pointer items-center gap-3">
                      <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--maroon))]" checked={!!stitch} onChange={(e) => (e.target.checked ? setStitchOpen(true) : setStitch(undefined))} />
                      Add stitched blouse
                    </label>
                    <span className="flex items-center gap-3 text-[14px] text-muted">
                      {stitch && (
                        <button className="underline" onClick={() => setStitchOpen(true)}>
                          Edit
                        </button>
                      )}
                      +{inr(p.stitchingPrice)}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="mt-6 hidden gap-3 md:flex">
              {colour.inStock ? (
                <>
                  <button className="btn-primary flex-1" onClick={() => addToBag(false)}>
                    Add to Cart · {inr(price + services)}
                  </button>
                  <button className="btn-ghost" onClick={() => addToBag(true)}>
                    Buy now
                  </button>
                </>
              ) : (
                <div className="w-full">
                  <p className="mb-2 font-medium">{colour.name} is sold out</p>
                  <NotifyMe key={p.id + colour.id} productId={p.id} colourId={colour.id} />
                </div>
              )}
            </div>
            {!colour.inStock && (
              <div className="mt-6 md:hidden">
                <p className="mb-2 font-medium">{colour.name} is sold out</p>
                <NotifyMe key={p.id + colour.id} productId={p.id} colourId={colour.id} />
              </div>
            )}

            <SareeOffers productId={p.id} />

            <div className="mt-4 flex gap-2">
              <button className="chip flex-1 justify-center" onClick={share} aria-label="Share">
                <Share2 size={16} /> Share
              </button>
            </div>

            <div className="mt-6">
              <PincodeCheck />
            </div>

            <PaymentTerms/>
            <div className="mt-6 flex flex-wrap gap-2 text-[13px]">
              {p.handloomMark && <span className="rounded-full bg-gold/15 px-3 py-1.5 text-ink">Handloom Mark certified</span>}
              <span className="rounded-full bg-sage/15 px-3 py-1.5">Secure payment · UPI, cards</span>
              <span className="rounded-full bg-sage/15 px-3 py-1.5">Exchange for damaged or wrong item only</span>
            </div>

          </div>
        </div>
      </div>

      {/* reviews */}
      <section id="reviews" className="page-x py-10">
        <div className="mb-8 flex items-end justify-between">
          <h2 className="font-serif text-d-4">Reviews</h2>
          {d.rating.count > 0 && (
            <p className="flex items-center gap-2 text-muted">
              <Stars value={d.rating.avg ?? 0} size={16} /> {d.rating.avg} out of 5
            </p>
          )}
        </div>
        {d.reviews.length === 0 ? (
          <p className="text-muted">No reviews yet. Reviews open once a saree has been delivered — they come only from verified buyers.</p>
        ) : (
          <ul className="grid gap-6 md:grid-cols-2">
            {d.reviews.map((r) => (
              <li key={r.id} className="card p-5">
                <Stars value={r.rating} />
                {r.title && <p className="mt-2 font-serif text-xl">{r.title}</p>}
                <p className="mt-1 text-[15px]">{r.body}</p>
                {r.photos.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {r.photos.map((ph) => (
                      <button
                        key={ph}
                        type="button"
                        onClick={() => setReviewPhoto(ph)}
                        className="overflow-hidden rounded-lg border border-line focus:outline-none focus:ring-2 focus:ring-gold"
                        aria-label="View review photo"
                      >
                        <img src={variant(ph, 'thumb')} alt="" className="h-20 w-16 object-cover transition-transform hover:scale-105" loading="lazy" />
                      </button>
                    ))}
                  </div>
                )}
                <p className="mt-3 text-[13px] text-muted">
                  {r.name} · verified buyer · {dateIN(r.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {d.completeTheLook.length > 0 && (
        <section className="page-x py-12">
          <div className="mb-8 flex items-center gap-4">
            <Draw className="w-10 text-gold">
              <Kalga />
            </Draw>
            <h2 className="font-serif text-d-4">Complete the look</h2>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6">
            {d.completeTheLook.map((c) => (
              <ProductCard key={c.id} p={c} />
            ))}
          </div>
        </section>
      )}
      {d.related.length > 0 && (
        <section className="page-x py-12">
          <h2 className="mb-10 font-serif text-[clamp(2.4rem,4.6vw,4rem)] leading-none">You may also <span className="italic text-maroon dark:text-gold">love</span></h2>
          <div className="no-scrollbar -mx-5 flex snap-x gap-4 overflow-x-auto px-5 md:mx-0 md:grid md:grid-cols-4 md:gap-6 md:px-0">
            {d.related.slice(0, 4).map((c) => (
              <div key={c.id} className="w-[64vw] shrink-0 snap-start md:w-auto">
                <ProductCard p={c} />
              </div>
            ))}
          </div>
        </section>
      )}
      <Recent exclude={p.id} />

      {/* mobile sticky buy bar */}
      {colour.inStock && (
        <div className="safe-bottom fixed bottom-0 left-0 z-[55] w-full border-t border-line bg-ivory/95 backdrop-blur-xl md:hidden">
          <SareeOfferStrip productId={p.id} />
          <div className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="font-serif text-xl leading-none">{inr(price + services)}</p>
              <p className="truncate text-[12px] text-muted">{colour.name}</p>
            </div>
            <button className="btn-ghost ml-auto min-h-[46px] px-4" onClick={() => addToBag(true)}>
              Buy now
            </button>
            <motion.button whileTap={{ scale: 0.96 }} transition={{ ease: EASE }} className="btn-primary min-h-[46px] px-5" onClick={() => addToBag(false)}>
              Add to Cart
            </motion.button>
          </div>
        </div>
      )}

      <Sheet open={stitchOpen} onClose={() => setStitchOpen(false)} title="Blouse measurements" side="bottom">
        <StitchForm
          value={stitch}
          onChange={(s) => {
            setStitch(s);
            setStitchOpen(false);
            toast('Measurements saved');
          }}
        />
      </Sheet>

      {reviewPhoto && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Customer review photo"
          onClick={() => setReviewPhoto(null)}
        >
          <button
            type="button"
            aria-label="Close photo"
            onClick={() => setReviewPhoto(null)}
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-ivory/90 text-ink shadow"
          >
            <X size={20} />
          </button>
          <img
            src={variant(reviewPhoto, 'main')}
            alt="Customer review"
            className="max-h-[85vh] max-w-full rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
