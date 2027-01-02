import { ArrowDown, ArrowUp, Check, Plus, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { inr, pctOff } from '@/lib/format';
import { frameStyle, parseFrame, variant } from '@/lib/image';
import { useUI } from '@/store';
import { Box, useReorder } from './kit';

export type AdminProduct = {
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

export type CollectionSummary = { id: string; title: string; isRuleBased: boolean };

const PICKER_STEP = 30;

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

/** Pick and order sarees for a homepage section. Used by Most Trending and Best Sellers. */
export default function SareePicker({
  name,
  max,
  products,
  collections,
  selectedIds,
  setSelectedIds,
  emptyNote,
  ordered = true,
  rowExtra,
  children,
}: {
  name: string;
  max: number;
  products: AdminProduct[];
  collections: CollectionSummary[];
  selectedIds: string[];
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
  emptyNote: string;
  /** False when the order of the picks means nothing: hides the arrows and offers "Add all". */
  ordered?: boolean;
  rowExtra?: (id: string, name: string) => ReactNode;
  children?: ReactNode;
}) {
  const toast = useUI((s) => s.toast);
  const [query, setQuery] = useState('');
  const [collectionId, setCollectionId] = useState('');
  const [activeOnly, setActiveOnly] = useState(true);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [hideAdded, setHideAdded] = useState(false);
  const [limit, setLimit] = useState(PICKER_STEP);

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

  const addProduct = (id: string) => {
    if (selectedSet.has(id)) return;
    if (selectedIds.length >= max) {
      toast(`You can select up to ${max} sarees.`, 'error');
      return;
    }
    setSelectedIds((prev) => [...prev, id]);
  };

  const removeProduct = (id: string) => {
    setSelectedIds((prev) => prev.filter((x) => x !== id));
  };

  const visibleCatalog = filtered.slice(0, limit);

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
      <div className="space-y-6 xl:sticky xl:top-5">
      {children}

        <Box>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl">
                Selected sarees{' '}
                <span className="text-[14px] font-sans text-muted">
                  ({selectedIds.length} / {max})
                </span>
              </h2>
              {ordered && <p className="text-[12px] text-muted">Drag rows or use the arrows to set the display order.</p>}
            </div>
            {selectedIds.length > 0 && (
              <button
                type="button"
                className="chip text-danger"
                onClick={() => {
                  if (confirm(`Remove all selected sarees from ${name}?`)) setSelectedIds([]);
                }}
              >
                <Trash2 size={14} /> Clear all
              </button>
            )}
          </div>

          {selectedProducts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line bg-paper p-6 text-center text-[14px] text-muted">
              <p className="font-medium text-ink">No sarees picked yet</p>
              <p className="mt-1">{emptyNote}</p>
            </div>
          ) : (
            <ol className="max-h-[60vh] divide-y divide-line overflow-y-auto pr-1">
              {selectedProducts.map(({ id, product: p }, i) => (
                <li
                  key={id}
                  {...(ordered ? bind(i) : {})}
                  className="flex items-center gap-3 py-3 transition-colors hover:bg-paper/60"
                >
                  {ordered && <span className="flex shrink-0 cursor-grab items-center gap-1 text-muted active:cursor-grabbing">
                    <Grip size={16} aria-hidden="true" />
                    <span className="w-5 text-center text-[12px] tabular-nums">{i + 1}</span>
                  </span>}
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
                        {rowExtra?.(id, p.name)}
                      </>
                    ) : (
                      <p className="text-[13px] text-danger">This saree was deleted and will be skipped.</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {ordered && <><button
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
                    </button></>}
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

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12px] text-muted">
              Showing {visibleCatalog.length} of {filtered.length} matching sarees
            </p>
            {!ordered && filtered.some((p) => !selectedSet.has(p.id)) && (
              <button type="button" className="chip" onClick={() => setSelectedIds((prev) => [...new Set([...prev, ...filtered.map((p) => p.id)])].slice(0, max))}>
                <Plus size={14} /> Add all {filtered.length}
              </button>
            )}
          </div>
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
  );
}
