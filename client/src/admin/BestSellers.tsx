import { ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Spinner } from '@/components/ui';
import { get, put } from '@/lib/api';
import { useUI } from '@/store';
import { Box, PageHead, Toggle } from './kit';
import SareePicker, { type AdminProduct, type CollectionSummary } from './SareePicker';

type Config = { enabled: boolean; productIds: string[] };
/** orderedCount: how many sarees the section shows from real orders when the switch is off. */
type Saved = Config & { orderedCount: number };

const MAX = 24;
const sarees = (n: number) => `${n} ${n === 1 ? 'saree' : 'sarees'}`;
const same = (a: Config, b: Config) => a.enabled === b.enabled && a.productIds.join() === b.productIds.join();

export default function BestSellers() {
  const toast = useUI((s) => s.toast);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [productIds, setProductIds] = useState<string[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [collections, setCollections] = useState<CollectionSummary[]>([]);

  const apply = (c: Saved) => {
    setSaved(c);
    setEnabled(c.enabled);
    setProductIds(c.productIds);
  };

  useEffect(() => {
    let active = true;
    setError('');
    Promise.all([
      get<Saved>('/admin/best-sellers'),
      get<{ items: AdminProduct[] }>('/admin/products'),
      get<{ items: CollectionSummary[] }>('/admin/collections?summary=1'),
    ])
      .then(([config, catalogue, groups]) => {
        if (!active) return;
        setProducts(catalogue.items);
        setCollections(groups.items.filter((c) => !c.isRuleBased));
        apply(config);
      })
      .catch((e) => {
        if (active) setError((e as Error).message || 'Could not load Best Sellers.');
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  if (error)
    return (
      <div className="card p-6 text-center">
        <p role="alert" className="text-danger">{error}</p>
        <button className="btn-primary mt-4" onClick={() => setAttempt((n) => n + 1)}>Retry</button>
      </div>
    );
  if (!saved) return <Spinner />;

  const dirty = !same(saved, { enabled, productIds });
  const visible = new Set(products.filter((p) => p.isActive && !p.trashed && p.stock > 0).map((p) => p.id));
  const showing = productIds.filter((id) => visible.has(id)).length;
  const fromOrders = saved.orderedCount
    ? `the sarees customers ordered most (${sarees(saved.orderedCount)} right now)`
    : 'the sarees customers order most. There are none to show yet, so the section stays hidden until an order comes in';

  const save = async () => {
    if (saving) return;
    if (enabled && !productIds.length) {
      toast('Add at least one saree before turning this on.', 'error');
      return;
    }
    setSaving(true);
    try {
      apply(await put<Saved>('/admin/best-sellers', { enabled, productIds }));
      toast(enabled ? 'Saved. Your picks are live in Best Sellers.' : 'Saved. Best Sellers now follows customer orders.');
    } catch (e) {
      toast((e as Error).message || 'Could not save changes.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHead
        title="Best Sellers"
        sub="Choose the sarees in the Best Sellers section of your homepage, or let customer orders decide."
        actions={
          <>
            <a href="/" target="_blank" rel="noreferrer" className="btn-ghost min-h-[42px] px-5">
              <ExternalLink size={16} /> View homepage
            </a>
            <button type="button" className="btn-primary min-h-[42px] px-5" disabled={!dirty || saving} onClick={() => void save()}>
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
          <span>You have unsaved changes to Best Sellers.</span>
          <div className="flex gap-2">
            <button type="button" className="chip" disabled={saving} onClick={() => apply(saved)}>Discard</button>
            <button type="button" className="btn-primary min-h-[36px] px-4 text-[13px]" disabled={saving} onClick={() => void save()}>
              {saving ? 'Saving…' : 'Save now'}
            </button>
          </div>
        </div>
      )}

      <SareePicker
        name="Best Sellers"
        max={MAX}
        products={products}
        collections={collections}
        selectedIds={productIds}
        setSelectedIds={setProductIds}
        emptyNote="Add sarees from the list, then turn on the switch above to show them on your homepage."
      >
        <Box title="What shoppers see">
          <Toggle label="Show my picked sarees" checked={enabled} onChange={setEnabled} />
          <p className="mt-2 text-[13px] text-muted">
            {!enabled
              ? `Off: the section shows ${fromOrders}. Your picks below stay saved for later.`
              : showing
                ? `On: the section shows your picks in the order below (${sarees(showing)} visible and in stock). Turn this off once real orders come in.`
                : productIds.length
                  ? `On, but none of your picks is visible and in stock. Until one is, the section shows ${fromOrders}.`
                  : 'Add at least one saree below to show your picks.'}
          </p>
          <p className="mt-2 text-[12px] text-muted">Hidden and sold-out sarees are left out automatically.</p>
        </Box>
      </SareePicker>
    </div>
  );
}
