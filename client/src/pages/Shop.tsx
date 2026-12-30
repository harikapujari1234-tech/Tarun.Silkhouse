import { CollectionNotes, stories } from './CollectionGuide';
import { Rosette } from './SilkEditorial';
import { range } from '@/lib/featured';
import { useBoot } from '@/store';
import { FabricCard } from './WeaveStore';
import { designs } from '@/lib/meenaDesigns';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { DoorArch, DoorRings } from '@/components/Arch';
import { CardSkeleton, ProductCard } from '@/components/ProductCard';
import { EASE, Empty, RichText, Sheet } from '@/components/ui';
import { cached, get } from '@/lib/api';
import { useLiveVersion } from '@/lib/live';
import { colourFamilies, occasionLabel, workLabel } from '@/lib/format';
import { useSeo } from '@/lib/hooks';
import type { Card } from '@/lib/types';

type Facets = { fabrics: { value: string; count: number }[]; works: { value: string; count: number }[]; colours: { value: string; count: number }[]; occasions: string[]; price: { min: number; max: number } };
type Col = { handle: string; title: string; description: string | null; image: string | null; accent: string | null; isEditorial: boolean };
type Page = { items: Card[]; total: number; page: number; pages: number };

const MULTI = ['fabric', 'occasion', 'colour', 'work'] as const;
const SORTS: [string, string][] = [
  ['featured', 'Featured'],
  ['new', 'Newest'],
  ['popular', 'Most loved'],
  ['price-asc', 'Price: low to high'],
  ['price-desc', 'Price: high to low'],
];

function Filters({ params, set, facets }: { params: URLSearchParams; set: (k: string, v: string | null) => void; facets: Facets | null }) {
  const list = (k: string) => (params.get(k) ?? '').split(',').filter(Boolean);
  const toggle = (k: string, v: string) => {
    const cur = list(k);
    const next = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
    set(k, next.length ? next.join(',') : null);
  };
  const group = (title: string, k: string, opts: { value: string; label: string; swatch?: string }[]) => (
    <fieldset className="border-b border-line py-5">
      <legend className="mb-3 font-serif text-xl">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {opts.map((o) => (
          <button key={o.value} type="button" className="chip" aria-pressed={list(k).includes(o.value)} onClick={() => toggle(k, o.value)}>
            {o.swatch && <span className="h-3.5 w-3.5 rounded-full border border-ink/15" style={{ background: o.swatch }} />}
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
  return (
    <div>
      {facets && group('Fabric', 'fabric', facets.fabrics.map((f) => ({ value: f.value, label: f.value })))}
      {group('Occasion', 'occasion', Object.entries(occasionLabel).map(([value, label]) => ({ value, label })))}
      {group(
        'Colour',
        'colour',
        colourFamilies.filter((c) => !facets || facets.colours.some((x) => x.value === c.value)).map((c) => ({ value: c.value, label: c.label, swatch: c.hex })),
      )}
      {facets && group('Work', 'work', facets.works.map((w) => ({ value: w.value, label: workLabel[w.value] ?? w.value })))}
      <fieldset className="border-b border-line py-5">
        <legend className="mb-3 font-serif text-xl">Price (₹)</legend>
        <div className="flex items-center gap-3">
          <input
            className="field"
            inputMode="numeric"
            placeholder={`${facets?.price.min ?? 0}`}
            defaultValue={params.get('min') ?? ''}
            onBlur={(e) => set('min', e.target.value.replace(/\D/g, '') || null)}
            aria-label="Minimum price"
          />
          <span className="text-muted">to</span>
          <input
            className="field"
            inputMode="numeric"
            placeholder={`${facets?.price.max ?? 30000}`}
            defaultValue={params.get('max') ?? ''}
            onBlur={(e) => set('max', e.target.value.replace(/\D/g, '') || null)}
            aria-label="Maximum price"
          />
        </div>
      </fieldset>
      <div className="space-y-3 py-5">
        <label className="flex min-h-[44px] items-center justify-between gap-3">
          <span>Blouse piece included</span>
          <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--maroon))]" checked={params.get('blouse') === '1'} onChange={(e) => set('blouse', e.target.checked ? '1' : null)} />
        </label>
        <label className="flex min-h-[44px] items-center justify-between gap-3">
          <span>In stock only</span>
          <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--maroon))]" checked={params.get('inStock') === '1'} onChange={(e) => set('inStock', e.target.checked ? '1' : null)} />
        </label>
      </div>
    </div>
  );
}

function MeenaGallery({query=""}:{query?:string}) {
  const [family, changeFamily] = useState('all');
  const visible = designs.filter(d=>(family==='all'||d[3]===family) && query.toLowerCase().trim().split(/\s+/).every(t=>[d[1],d[2],d[3],'meenakari saree border','ts-'+d[0]].join(' ').toLowerCase().includes(t)));

  return <section className="page-x py-10 silk-gallery">
    <p className="my-5 text-center text-sm">Catalogue prices · Confirm current prices and stock with the store. <button className="underline" onClick={() => location.reload()}>Retry shop</button></p>
    <div role="group" aria-label="Filter photographs by colour" className="guide-tabs swatch-tabs">
      {['all',...new Set(designs.map(d=>d[3]))].map(f=><button key={f} aria-pressed={family===f} onClick={()=>changeFamily(f)}>
        {f!=='all' && <i style={{backgroundColor:designs.find(d=>d[3]===f)?.[4]}}/>}{f}
      </button>)}
    </div>
    {!visible.length && <p>No matching Meenakari designs. <Link to="/collections/meenakari">Browse all designs</Link></p>}
    <div className="fabric-grid">{visible.map(d=><FabricCard d={d} key={d[0]}/>)}</div>
  </section>;
}

export default function Shop({ editorial = false }: { editorial?: boolean }) {
  const { handle } = useParams();
  const [params, setParams] = useSearchParams();
  const [facets, setFacets] = useState<Facets | null>(null);
  const [loaded, setCol] = useState<Col | null>(null);
  const known = useBoot(s => s.boot?.collections.find(c => c.handle === handle));
  const preset = range.find(([, slug]) => slug === handle);
  const col = loaded?.handle === handle ? loaded : null;
  const label = col?.title || known?.title || preset?.[0];
  const [items, setItems] = useState<Card[] | null>(null);
  const [meta, setMeta] = useState<{ total: number; page: number; pages: number }>({ total: 0, page: 1, pages: 1 });
  const [loadingMore, setLoadingMore] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useSeo(label ?? (params.get('q') ? `Search: ${params.get('q')}` : 'Shop all sarees'), col?.description?.replace(/<[^>]+>/g, '').slice(0, 160));

  useEffect(() => {
    cached<Facets>('/facets', 300_000).then(setFacets).catch(() => {});
  }, []);
  useEffect(() => {
    setCol(null);
    if (!handle) return;
    let active = true;
    get<{ collection: Col }>(`/collections/${handle}`)
      .then((r) => { if (active) setCol(r.collection); })
      .catch(() => {});
    return () => { active = false; };
  }, [handle]);

  const query = useMemo(() => {
    const q = new URLSearchParams();
    for (const [k, v] of params) if (v) q.set(k, v);
    if (handle) q.set('collection', handle);
    q.set('limit', handle === 'meenakari' ? '24' : '12');
    return q;
  }, [params, handle]);

  const liveVersion = useLiveVersion();
  const lastQuery = useRef('');
  useEffect(() => {
    let alive = true;
    const qs = query.toString();
    const sameQuery = qs === lastQuery.current && liveVersion > 0;
    lastQuery.current = qs;
    if (!sameQuery) {
      setItems(null);
      setErr(null);
    }
    get<Page>(`/products?${qs}`)
      .then((r) => {
        if (!alive) return;
        setItems(r.items);
        setMeta(r);
      })
      .catch((e) => alive && !sameQuery && setErr((e as Error).message));
    return () => {
      alive = false;
    };
  }, [query, liveVersion]);

  const loadMore = async () => {
    setLoadingMore(true);
    const q = new URLSearchParams(query);
    q.set('page', String(meta.page + 1));
    try {
      const r = await get<Page>(`/products?${q.toString()}`);
      setItems((x) => [...(x ?? []), ...r.items]);
      setMeta(r);
    } finally {
      setLoadingMore(false);
    }
  };

  const set = (k: string, v: string | null) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };
  const active: [string, string][] = [];
  for (const k of MULTI) for (const v of (params.get(k) ?? '').split(',').filter(Boolean)) active.push([k, v]);
  if (params.get('sale')) active.push(['sale', 'On sale']);
  if (params.get('min')) active.push(['min', `From ₹${params.get('min')}`]);
  if (params.get('max')) active.push(['max', `Up to ₹${params.get('max')}`]);
  const removeChip = (k: string, v: string) => {
    if (k === 'sale' || k === 'min' || k === 'max') return set(k, null);
    const next = (params.get(k) ?? '').split(',').filter((x) => x && x !== v);
    set(k, next.length ? next.join(',') : null);
  };
  const chipLabel = (k: string, v: string) => (k === 'occasion' ? occasionLabel[v] : k === 'colour' ? (colourFamilies.find((c) => c.value === v)?.label ?? v) : k === 'work' ? (workLabel[v] ?? v) : v);

  const meena = handle === 'meenakari' || (!handle && params.get('q')?.trim().toLowerCase() === 'meenakari');
  const gallery = (meena || (!handle && !params.has('sale') && [...params.keys()].every(k=>['sort','q'].includes(k)))) && !!err;
  const portrait = col?.image || known?.image || (preset ? '/boutique/' + preset[1] + '.webp#lx=50,8,1' : items?.[0]?.images[0]?.url);
  const cover = handle ? portrait : gallery ? '/boutique/meenakari.webp' : items?.[0]?.images[0]?.url;
  const story = stories.find(s=>s[0]===handle);
  const emptyCollection = preset && err === 'Collection not found';
  const isEdit = editorial || col?.isEditorial;
  const accent = col?.accent ?? '#6B1F2A';
  const title = label ?? (params.get('q') ? `“${params.get('q')}”` : params.get('sale') ? 'Summer Sale' : occasionLabel[params.get('occasion') || ''] || 'All sarees');

  return (
    <div>
      {/* -------- temple banner: the collection's name large, its saree in a gold doorway */}
      <section className="silk-collection relative overflow-hidden text-[#FBF7F0]" style={{ background: `radial-gradient(ellipse 60% 90% at 72% 60%, ${isEdit ? accent : story?.[4] || '#6E1E2C'} 0%, ${story?.[5] || '#3A0F18'} 68%, #170b0f 100%)` }}>
        <Rosette />
        <div className="butti pointer-events-none absolute left-0 top-0 h-full w-full opacity-45" />
        <div className={`page-x relative grid items-end gap-3 pt-10 md:min-h-[420px] md:gap-10 md:pt-14 lg:min-h-[520px] ${cover ? 'grid-cols-[minmax(0,1fr)_37%] md:grid-cols-[minmax(0,1fr)_36%]' : ''}`}>
          <div className="min-w-0 pb-9 md:pb-[80px]" style={{ containerType: "inline-size" }}>
            <nav className="text-[14px] text-[#FBF7F0]/60" aria-label="Breadcrumb">
              <Link to="/" className="hover:text-[#FBF7F0]">Home</Link> <span aria-hidden>/</span> <Link to="/shop" className="hover:text-[#FBF7F0]">Shop</Link>
              {label && (
                <>
                  {' '}
                  <span className="hidden md:inline"><span aria-hidden>/</span> {label}</span>
                </>
              )}
            </nav>
            <h1 className="mt-5 font-serif leading-[0.99] tracking-[-0.025em] [overflow-wrap:anywhere] [text-wrap:balance]" style={{ fontSize: title.length > 22 ? 'clamp(1.35rem, 13cqw, 6.5rem)' : 'clamp(1.65rem, 17cqw, 8rem)' }}>
              {(() => {
                const w = title.split(' ');
                if (w.length > 1) return (<>{w.slice(0, -1).join(' ')} <span className="italic text-[#E6C27A]">{w[w.length - 1]}</span></>);
                return label ? <>{title} <span className="italic text-[#E6C27A]">sarees</span></> : title;
              })()}
            </h1>
            {!col?.description && story && <p className="guide-caption">{story[3]}</p>}
            {col?.description && <RichText html={col.description} className="mt-6 max-w-[520px] text-[17px] leading-relaxed text-[#FBF7F0]/75 md:text-[18px] [&_a]:text-[#E6C27A]" />}
            {gallery && <p className="design-count mt-5 text-[15px] text-[#E6C27A]">Meenakari catalogue</p>}
          </div>
          {cover && (
            <div className="relative ml-auto mr-[5%] mt-2 aspect-[4/5] w-[90%] max-w-[365px] md:mr-[8%]">
              <DoorRings w="100%" h="100%" step={16} count={2} />
              <DoorArch key={cover} url={cover} alt={label || title} eager sizes="(max-width: 768px) 32vw, 365px" className="absolute inset-0 h-full w-full shadow-2xl" />
            </div>
          )}
        </div>
        <div className="zari-band" aria-hidden />
      </section>

      {gallery ? <MeenaGallery query={params.get("q")||""} /> : emptyCollection ? null : <>
      <div className="sticky top-[var(--header-h)] z-40 w-full border-b border-line bg-ivory shadow-sm lg:static lg:border-0 lg:bg-transparent lg:shadow-none">
        <div className="page-x grid grid-cols-2 items-center gap-3 py-3 lg:flex lg:items-center lg:justify-end lg:pb-0 lg:pt-8">
          <button
            type="button"
            onClick={() => setSheet(true)}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-line bg-paper px-4 text-[14px] font-medium text-ink transition-colors hover:border-ink/40 lg:hidden"
          >
            <SlidersHorizontal size={16} className="shrink-0" />
            <span>Filters{active.length > 0 ? ` (${active.length})` : ''}</span>
          </button>
          <div className="relative flex w-full items-center lg:w-auto lg:gap-2.5">
            <span className="hidden text-[14px] text-muted lg:inline">Sort</span>
            <div className="relative w-full lg:w-auto">
              <select
                aria-label="Sort sarees"
                className="h-11 w-full appearance-none rounded-full border border-line bg-paper pl-4 pr-10 text-center text-[14px] font-medium text-ink outline-none transition-colors hover:border-ink/40 focus:border-gold lg:min-w-[190px] lg:text-left"
                value={params.get('sort') ?? 'featured'}
                onChange={(e) => set('sort', e.target.value === 'featured' ? null : e.target.value)}
              >
                {SORTS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted"
              />
            </div>
          </div>
        </div>
      </div>
      <div className="page-x py-6 lg:pt-6">

        {active.length > 0 && (
          <div className="mb-6 flex flex-wrap gap-2">
            {active.map(([k, v]) => (
              <button key={`${k}${v}`} className="chip border-ink bg-ink text-ivory" onClick={() => removeChip(k, v)}>
                {chipLabel(k, v)} <X size={14} />
              </button>
            ))}
            <button className="text-[14px] underline underline-offset-4" onClick={() => setParams(params.get('q') ? { q: params.get('q')! } : {}, { replace: true })}>
              Clear all
            </button>
          </div>
        )}

        <div className="grid gap-10 lg:grid-cols-12">
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-[calc(var(--header-h)+16px)] max-h-[calc(100vh-var(--header-h)-32px)] overflow-y-auto pr-4" data-lenis-prevent>
              <Filters params={params} set={set} facets={facets} />
            </div>
          </aside>
          <div className="lg:col-span-9">
            {err ? (
              <Empty title="We could not load sarees" body={err} action={<button className="btn-primary" onClick={() => setParams(new URLSearchParams(params))}>Try again</button>} />
            ) : items && items.length === 0 ? (
              <Empty title="No sarees match these filters" body="Try removing a filter or two — new weaves arrive every week." action={<button className="btn-primary" onClick={() => setParams({}, { replace: true })}>Clear filters</button>} />
            ) : (
              <motion.div layout className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6">
                <AnimatePresence mode="popLayout">
                  {(items ?? Array.from({ length: 6 }, () => null)).map((p, i) =>
                    p ? (
                      <motion.div key={p.id} className="shop-reveal" layout initial={false} exit={{ opacity: 0 }} transition={{ duration: 0.7, ease: EASE, delay: Math.min(i % 12, 6) * 0.04 }}>
                        <ProductCard p={p} priority={i < 2} sizes="(min-width:1024px) 25vw, 50vw" />
                      </motion.div>
                    ) : (
                      <CardSkeleton key={i} />
                    ),
                  )}
                </AnimatePresence>
              </motion.div>
            )}
            {items && meta.page < meta.pages && (
              <div className="mt-14 text-center">
                <button className="btn-ghost" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? 'Loading…' : 'Load more sarees'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <Sheet
        open={sheet}
        onClose={() => setSheet(false)}
        title="Filters"
        side="bottom"
        footer={
          <button className="btn-primary w-full" onClick={() => setSheet(false)}>
            Show sarees
          </button>
        }
      >
        <Filters params={params} set={set} facets={facets} />
      </Sheet>
      </>}
      {handle && story && <CollectionNotes handle={handle} unavailable={!!emptyCollection || !!err || (items?.length===0 && !params.size)} />}
    </div>
  );
}
