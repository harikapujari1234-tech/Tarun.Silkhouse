import { ArrowDown, ArrowUp, Check, ExternalLink, Plus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Spinner } from '@/components/ui';
import { get, put } from '@/lib/api';
import { inr, pctOff } from '@/lib/format';
import { frameStyle, parseFrame, variant } from '@/lib/image';
import { useUI } from '@/store';
import { Box, Field, PageHead, useReorder } from './kit';

type AdminProduct = {
  id: string;
  name: string;
  slug: string;
  fabric: string;
  trashed?: boolean;
  collections: string[];
  price: number; // rupees
  mrp: number; // rupees
  isActive: boolean;
  stock: number;
  image: string | null;
};

type CollectionSummary = { id: string; title: string; isRuleBased: boolean };

type TrendingConfig = {
  title: string;
  subtitle: string;
  productIds: string[];
};

const MAX_TRENDING = 48;
const PICKER_STEP = 30;
const DEFAULT_TITLE = 'Most Trending';
const DEFAULT_SUBTITLE = 'Handpicked favourites loved by our customers';

function Thumb({ url, alt }: { url: string | null; alt: string }) {
  if (!url) {
    return (
      <div className="flex h-16 w-12 shrink-0 items-center justify-center rounded-lg bg-blush text-[10px] text-muted">
        No pic
      </div>
    );
  }
  const { src, frame } = parseFrame(url);
  return (
    <img
      src={variant(src, 'thumb')}
      style={frameStyle(frame)}
      alt={alt}
      loading="lazy"
      className="h-16 w-12 shrink-0 rounded-lg bg-blush object-cover"
    />
  );
}

function PriceLine({ price, mrp }: { price: number; mrp: number }) {
  const pricePaise = Math.round(price * 100);
  const mrpPaise = Math.round(mrp * 100);
  const off = pctOff(pricePaise, mrpPaise);
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-[13px]">
      <strong className="font-medium text-ink">{inr(pricePaise)}</strong>
      {mrpPaise > pricePaise && <del className="text-muted">{inr(mrpPaise)}</del>}
      {off > 0 && <span className="rounded bg-sage/20 px-1.5 py-0.5 text-[11px] font-medium">{off}% off</span>}
    </span>
  );
}

export default function Trending() {
  const toast = useUI((s) => s.toast);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [collections, setCollections] = useState<CollectionSummary[]>([]);

  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [subtitle, setSubtitle] = useState(DEFAULT_SUBTITLE);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [savedSnapshot, setSavedSnapshot] = useState('');

  const [query, setQuery] = useState('');
  const [collectionId, setCollectionId] = useState('');
  const [activeOnly, setActiveOnly] = useState(true);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [hideAdded, setHideAdded] = useState(false);
  const [limit, setLimit] = useState(PICKER_STEP);
  const [attempt, setAttempt] = useState(0);

  const snapshot = (t: string, sub: string, ids: string[]) =>
    JSON.stringify({ title: t.trim(), subtitle: sub.trim(), productIds: ids });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([
      get<TrendingConfig>('/admin/trending'),
      get<{ items: AdminProduct[] }>('/admin/products'),
      get<{ items: CollectionSummary[] }>('/admin/collections?summary=1'),
    ])
      .then(([cfg, prodRes, colRes]) => {
        if (!active) return;
        const t = cfg.title || DEFAULT_TITLE;
        const sub = cfg.subtitle ?? DEFAULT_SUBTITLE;
        const ids = Array.isArray(cfg.productIds) ? cfg.productIds : [];
        setTitle(t);
        setSubtitle(sub);
        setSelectedIds(ids);
        setSavedSnapshot(snapshot(t, sub, ids));
        setProducts(prodRes.items);
        setCollections(colRes.items.filter((c) => !c.isRuleBased));
      })
      .catch((e) => {
        if (active) setError((e as Error).message || 'Could not load Most Trending settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedProducts = useMemo(
    () => selectedIds.map((id) => ({ id, product: byId.get(id) })),
    [selectedIds, byId],
  );

  const { bind, move, Grip } = useReorder(selectedIds, setSelectedIds);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return products.filter((p) => {
      if (p.trashed) return false;
      if (activeOnly && !p.isActive) return false;
      if (inStockOnly && p.stock <= 0) return false;
      if (hideAdded && selectedSet.has(p.id)) return false;
      if (collectionId && !p.collections.includes(collectionId)) return false;
      if (term && !`${p.name} ${p.fabric} ${p.slug}`.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [products, query, collectionId, activeOnly, inStockOnly, hideAdded, selectedSet]);

  const dirty = savedSnapshot !== '' && snapshot(title, subtitle, selectedIds) !== savedSnapshot;

  const addProduct = (id: string) => {
    if (selectedSet.has(id)) return;
    if (selectedIds.length >= MAX_TRENDING) {
      toast(`You can select up to ${MAX_TRENDING} trending sarees.`, 'error');
      return;
    }
    setSelectedIds((prev) => [...prev, id]);
  };

  const removeProduct = (id: string) => {
    setSelectedIds((prev) => prev.filter((x) => x !== id));
  };

  const save = async () => {
    if (saving) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      toast('Enter a section title.', 'error');
      return;
    }
    setSaving(true);
    try {
      const saved = await put<TrendingConfig>('/admin/trending', {
        title: cleanTitle,
        subtitle: subtitle.trim(),
        productIds: selectedIds,
      });
      setTitle(saved.title);
      setSubtitle(saved.subtitle);
      setSelectedIds(saved.productIds);
      setSavedSnapshot(snapshot(saved.title, saved.subtitle, saved.productIds));
      toast('Most Trending saved — live on the storefront');
    } catch (e) {
      toast((e as Error).message || 'Could not save changes.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner />;
  if (error) {
    return (
      <div className="card p-6 text-center">
        <p role="alert" className="text-danger">
          {error}
        </p>
        <button className="btn-primary mt-4" onClick={() => setAttempt((n) => n + 1)}>
          Retry
        </button>
      </div>
    );
  }

  const visibleCatalog = filtered.slice(0, limit);

  return (
    <div>
      <PageHead
        title="Most Trending"
        sub="Select and arrange the sarees featured in the Most Trending section on your homepage."
        actions={
          <>
            <a href="/" target="_blank" rel="noreferrer" className="btn-ghost min-h-[42px] px-5">
              <ExternalLink size={16} /> View homepage
            </a>
            <button
              type="button"
              className="btn-primary min-h-[42px] px-5"
              disabled={!dirty || saving}
              onClick={() => void save()}
            >
              {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
            </button>
          </>
        }
      />

      {dirty && (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold bg-gold/10 px-4 py-3 text-[14px]"
        >
          <span>You have unsaved changes to Most Trending.</span>
          <div className="flex gap-2">
            <button
              type="button"
              className="chip"
              disabled={saving}
              onClick={() => {
                const parsed = JSON.parse(savedSnapshot) as TrendingConfig;
                setTitle(parsed.title);
                setSubtitle(parsed.subtitle);
                setSelectedIds(parsed.productIds);
              }}
            >
              Discard
            </button>
            <button type="button" className="btn-primary min-h-[36px] px-4 text-[13px]" disabled={saving} onClick={() => void save()}>
              {saving ? 'Saving…' : 'Save now'}
            </button>
          </div>
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <div className="space-y-6 xl:sticky xl:top-5">
          <Box title="Section heading">
            <div className="space-y-3">
              <Field label="Title">
                <input
                  className="field"
                  maxLength={80}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={DEFAULT_TITLE}
                />
              </Field>
              <Field label="Subtitle (optional)">
                <input
                  className="field"
                  maxLength={160}
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder={DEFAULT_SUBTITLE}
                />
              </Field>
            </div>
          </Box>

          <Box>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-serif text-xl">
                  Selected sarees{' '}
                  <span className="text-[14px] font-sans text-muted">
                    ({selectedIds.length} / {MAX_TRENDING})
                  </span>
                </h2>
                <p className="text-[12px] text-muted">Drag rows or use the arrows to set the display order.</p>
              </div>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  className="chip text-danger"
                  onClick={() => {
                    if (confirm('Remove all selected sarees from Most Trending?')) setSelectedIds([]);
                  }}
                >
                  <Trash2 size={14} /> Clear all
                </button>
              )}
            </div>

            {selectedProducts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-paper p-6 text-center text-[14px] text-muted">
                <p className="font-medium text-ink">No sarees picked yet</p>
                <p className="mt-1">
                  Add sarees from the list to curate this section. Until you save at least one saree, the homepage shows
                  popular sarees automatically.
                </p>
              </div>
            ) : (
              <ol className="max-h-[60vh] divide-y divide-line overflow-y-auto pr-1">
                {selectedProducts.map(({ id, product: p }, i) => (
                  <li
                    key={id}
                    {...bind(i)}
                    className="flex items-center gap-3 py-3 transition-colors hover:bg-paper/60"
                  >
                    <span className="flex shrink-0 cursor-grab items-center gap-1 text-muted active:cursor-grabbing">
                      <Grip size={16} aria-hidden="true" />
                      <span className="w-5 text-center text-[12px] tabular-nums">{i + 1}</span>
                    </span>
                    <Thumb url={p?.image ?? null} alt={p?.name ?? 'Removed saree'} />
                    <div className="min-w-0 flex-1">
                      {p ? (
                        <>
                          <p className="truncate text-[14px] font-medium">{p.name}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <PriceLine price={p.price} mrp={p.mrp} />
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                            <span className="rounded bg-blush px-1.5 py-0.5 text-muted">{p.fabric}</span>
                            {p.trashed && <span className="rounded bg-danger/10 px-1.5 py-0.5 text-danger">Trashed (hidden)</span>}
                            {!p.trashed && !p.isActive && (
                              <span className="rounded bg-danger/10 px-1.5 py-0.5 text-danger">Hidden on store</span>
                            )}
                            {p.stock <= 0 ? (
                              <span className="rounded bg-danger/10 px-1.5 py-0.5 text-danger">Sold out</span>
                            ) : (
                              <span className="rounded bg-paper px-1.5 py-0.5 text-muted">{p.stock} in stock</span>
                            )}
                          </div>
                        </>
                      ) : (
                        <p className="text-[13px] text-danger">This saree was deleted and will be skipped.</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        className="rounded-lg p-1.5 hover:bg-blush disabled:opacity-30"
                        disabled={i === 0}
                        aria-label={`Move ${p?.name ?? 'saree'} up`}
                        onClick={() => move(i, i - 1)}
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        type="button"
                        className="rounded-lg p-1.5 hover:bg-blush disabled:opacity-30"
                        disabled={i === selectedProducts.length - 1}
                        aria-label={`Move ${p?.name ?? 'saree'} down`}
                        onClick={() => move(i, i + 1)}
                      >
                        <ArrowDown size={15} />
                      </button>
                      <button
                        type="button"
                        className="rounded-lg p-1.5 text-danger hover:bg-blush"
                        aria-label={`Remove ${p?.name ?? 'saree'}`}
                        onClick={() => removeProduct(id)}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Box>
        </div>

        <Box title="Add sarees">
          <div className="space-y-3">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                type="search"
                className="field pl-10"
                placeholder="Search by saree name, fabric or slug…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(PICKER_STEP);
                }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                className="field min-w-[180px] flex-1"
                aria-label="Filter by collection"
                value={collectionId}
                onChange={(e) => {
                  setCollectionId(e.target.value);
                  setLimit(PICKER_STEP);
                }}
              >
                <option value="">All collections</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-2 text-[13px]">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[rgb(var(--maroon))]"
                  checked={activeOnly}
                  onChange={(e) => setActiveOnly(e.target.checked)}
                />
                Visible only
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[rgb(var(--maroon))]"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                />
                In stock only
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[rgb(var(--maroon))]"
                  checked={hideAdded}
                  onChange={(e) => setHideAdded(e.target.checked)}
                />
                Hide already added
              </label>
            </div>

            <p className="text-[12px] text-muted">
              Showing {visibleCatalog.length} of {filtered.length} matching sarees
            </p>
          </div>

          {visibleCatalog.length === 0 ? (
            <p className="mt-4 rounded-xl bg-paper p-5 text-center text-[14px] text-muted">
              No sarees match your current search or filters.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {visibleCatalog.map((p) => {
                const added = selectedSet.has(p.id);
                return (
                  <li key={p.id} className="flex items-center gap-3 py-3">
                    <Thumb url={p.image} alt={p.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium">{p.name}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <PriceLine price={p.price} mrp={p.mrp} />
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                        <span className="rounded bg-blush px-1.5 py-0.5 text-muted">{p.fabric}</span>
                        {!p.isActive && <span className="rounded bg-line px-1.5 py-0.5 text-muted">Hidden</span>}
                        {p.stock <= 0 ? (
                          <span className="rounded bg-danger/10 px-1.5 py-0.5 text-danger">Sold out</span>
                        ) : (
                          <span className="rounded bg-paper px-1.5 py-0.5 text-muted">{p.stock} left</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => (added ? removeProduct(p.id) : addProduct(p.id))}
                      className={
                        added
                          ? 'chip shrink-0 border-maroon bg-maroon text-white hover:bg-maroon/90'
                          : 'chip shrink-0 border-ink/25 hover:border-ink hover:bg-blush'
                      }
                    >
                      {added ? (
                        <>
                          <Check size={14} /> Added
                        </>
                      ) : (
                        <>
                          <Plus size={14} /> Add
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {filtered.length > visibleCatalog.length && (
            <button
              type="button"
              className="btn-ghost mt-4 w-full"
              onClick={() => setLimit((n) => n + PICKER_STEP)}
            >
              Show more ({filtered.length - visibleCatalog.length} remaining)
            </button>
          )}
        </Box>
      </div>
    </div>
  );
}
