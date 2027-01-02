import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Spinner } from '@/components/ui';
import { get, put } from '@/lib/api';
import { dateIN, inr } from '@/lib/format';
import { useUI } from '@/store';
import { Box, Field, Toggle } from './kit';
import SareePicker, { type AdminProduct, type CollectionSummary } from './SareePicker';

/** Amounts arrive and leave in paise; the form works in rupees. */
type Offers = {
  reward: { enabled: boolean; items: { productId: string; amount: number }[]; minNext: number; days: number };
  bulk: { enabled: boolean; tiers: { qty: number; amount: number }[] };
};
type Issued = { orderId: string; number: string; name: string; amount: number; state: 'pending' | 'ready' | 'used' | 'expired'; code?: string; expiresAt?: string };
type Form = {
  rewardOn: boolean;
  ids: string[];
  amounts: Record<string, string>;
  base: string;
  minNext: string;
  days: string;
  bulkOn: boolean;
  tiers: { qty: string; amount: string }[];
};

const MAX = 1000;
const toForm = (o: Offers): Form => ({
  rewardOn: o.reward.enabled,
  ids: o.reward.items.map((i) => i.productId),
  amounts: Object.fromEntries(o.reward.items.map((i) => [i.productId, String(i.amount / 100)])),
  base: String((o.reward.items[0]?.amount ?? 50000) / 100),
  minNext: String(o.reward.minNext / 100),
  days: String(o.reward.days),
  bulkOn: o.bulk.enabled,
  tiers: o.bulk.tiers.map((t) => ({ qty: String(t.qty), amount: String(t.amount / 100) })),
});
const paise = (v: string) => Math.round(Number(v) * 100);
const toOffers = (f: Form): Offers => ({
  reward: {
    enabled: f.rewardOn,
    items: f.ids.map((id) => ({ productId: id, amount: paise(f.amounts[id] ?? f.base) })),
    minNext: paise(f.minNext),
    days: Number(f.days),
  },
  bulk: { enabled: f.bulkOn, tiers: f.tiers.map((t) => ({ qty: Number(t.qty), amount: paise(t.amount) })) },
});
const stateLabel = { pending: 'Waiting for delivery', ready: 'Ready to use', used: 'Used', expired: 'Expired' };

export default function OffersAdmin({ view }: { view: 'reward' | 'bulk' }) {
  const toast = useUI((s) => s.toast);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [issued, setIssued] = useState<Issued[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [collections, setCollections] = useState<CollectionSummary[]>([]);

  const apply = (o: Offers) => {
    const f = toForm(o);
    setForm(f);
    setSaved(JSON.stringify(toOffers(f)));
  };
  useEffect(() => {
    let active = true;
    setError('');
    Promise.all([
      get<{ offers: Offers; rewards: Issued[] }>('/admin/offers'),
      get<{ items: AdminProduct[] }>('/admin/products'),
      get<{ items: CollectionSummary[] }>('/admin/collections?summary=1'),
    ])
      .then(([o, catalogue, groups]) => {
        if (!active) return;
        setProducts(catalogue.items);
        setCollections(groups.items.filter((c) => !c.isRuleBased));
        setIssued(o.rewards);
        apply(o.offers);
      })
      .catch((e) => active && setError((e as Error).message || 'Could not load the offers.'));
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
  if (!form) return <Spinner />;

  const set = (v: Partial<Form>) => setForm((f) => f && { ...f, ...v });
  const dirty = JSON.stringify(toOffers(form)) !== saved;
  const setTier = (i: number, v: Partial<Form['tiers'][number]>) => set({ tiers: form.tiers.map((t, n) => (n === i ? { ...t, ...v } : t)) });

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const r = await put<{ offers: Offers }>('/admin/offers', toOffers(form));
      apply(r.offers);
      const on = [r.offers.reward.enabled && 'Next-order reward', r.offers.bulk.enabled && 'Buy more, save more'].filter(Boolean);
      toast(on.length ? `Saved. Live in the shop: ${on.join(' and ')}.` : 'Saved. Both offers are off.');
    } catch (e) {
      toast((e as Error).message || 'Could not save the offers.', 'error');
    } finally {
      setSaving(false);
    }
  };
  const saveBar = (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <p role="status" className="text-[14px] text-muted">{dirty ? 'You have unsaved changes.' : 'All changes saved.'}</p>
      <div className="flex gap-2">
        {dirty && <button type="button" className="btn-ghost min-h-[42px] px-5" disabled={saving} onClick={() => apply(JSON.parse(saved) as Offers)}>Discard</button>}
        <button type="button" className="btn-primary min-h-[42px] px-5" disabled={!dirty || saving} onClick={() => void save()}>{saving ? 'Saving…' : 'Save changes'}</button>
      </div>
    </div>
  );

  if (view === 'bulk')
    return (
      <div className="max-w-2xl">
        {saveBar}
        <Box title="Buy more, save more">
          <Toggle label="Show this offer in the shop" checked={form.bulkOn} onChange={(bulkOn) => set({ bulkOn })} />
          <p className="mb-4 mt-1 text-[13px] text-muted">The amount comes off the order automatically, with no code. Any sarees count, even different ones.</p>
          <ul className="space-y-3">
            {form.tiers.map((t, i) => (
              <li key={i} className="flex items-end gap-3">
                <div className="flex-1"><Field label="Number of sarees"><input className="field" type="number" min={2} max={50} value={t.qty} onChange={(e) => setTier(i, { qty: e.target.value })} /></Field></div>
                <div className="flex-1"><Field label="Amount off (₹)"><input className="field" type="number" min={1} value={t.amount} onChange={(e) => setTier(i, { amount: e.target.value })} /></Field></div>
                <button type="button" aria-label={`Remove the ${t.qty} sarees amount`} className="mb-1 rounded-lg p-3 text-danger hover:bg-blush" onClick={() => set({ tiers: form.tiers.filter((_, n) => n !== i) })}><Trash2 size={17} /></button>
              </li>
            ))}
          </ul>
          {form.tiers.length < 6 && (
            <button type="button" className="chip mt-4" onClick={() => {
              const last = form.tiers.at(-1);
              set({ tiers: [...form.tiers, last ? { qty: String(Number(last.qty) + 1), amount: '' } : { qty: '3', amount: '' }] });
            }}><Plus size={14} /> Add an amount</button>
          )}
          <p className="mt-4 text-[13px] text-muted">The last amount also applies to bigger orders. For example, if it is for 4 sarees, 5 sarees get it too. If a customer also enters a code, only the bigger discount is used.</p>
        </Box>
      </div>
    );

  return (
    <div>
      {saveBar}
      <SareePicker
        name="the next-order reward"
        max={MAX}
        products={products}
        collections={collections}
        selectedIds={form.ids}
        setSelectedIds={(v) => setForm((f) => f && { ...f, ids: typeof v === 'function' ? v(f.ids) : v })}
        emptyNote="Add the sarees that earn money off the next order."
        ordered={false}
        rowExtra={(id, name) => (
          <label className="mt-2 flex items-center gap-2 text-[13px]">
            ₹ <input className="field min-h-0 w-28 px-3 py-1.5" type="number" min={1} aria-label={`Amount off the next order for ${name}`}
              value={form.amounts[id] ?? form.base} onChange={(e) => set({ amounts: { ...form.amounts, [id]: e.target.value } })} /> off on next order
          </label>
        )}
      >
        <Box title="Next-order reward">
          <Toggle label="Show this offer in the shop" checked={form.rewardOn} onChange={(rewardOn) => set({ rewardOn })} />
          <p className="mb-4 mt-1 text-[13px] text-muted">When you mark the order Delivered, the customer gets a one-time code on their order page and by email.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Amount off (₹)"><input className="field" type="number" min={1} value={form.base} onChange={(e) => set({ base: e.target.value })} /></Field>
            <Field label="Minimum next order (₹)"><input className="field" type="number" min={0} value={form.minNext} onChange={(e) => set({ minNext: e.target.value })} /></Field>
            <Field label="Code valid for (days)"><input className="field" type="number" min={1} max={730} value={form.days} onChange={(e) => set({ days: e.target.value })} /></Field>
          </div>
          <p className="mt-3 text-[13px] text-muted">New sarees you add use this amount. You can change it for each saree below.</p>
          {form.ids.length > 0 && <button type="button" className="chip mt-3" onClick={() => set({ amounts: {} })}>Use ₹{form.base || '0'} for all selected sarees</button>}
          <p className="mt-3 text-[13px] text-muted">If one order has several of these sarees, the customer gets the highest amount once. Changes here don’t affect orders already placed.</p>
        </Box>
      </SareePicker>
      <Box title="Rewards given" className="mt-6">
        {!issued.length ? <p className="text-[14px] text-muted">None yet. They appear here when a customer orders one of these sarees.</p> : (
          <ul className="divide-y divide-line text-[14px]">
            {issued.map((r) => (
              <li key={r.orderId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                <span><Link className="underline" to={`/admin/orders/${r.orderId}`}>{r.number}</Link> · {r.name}</span>
                <span className="text-muted">{inr(r.amount)} off · {stateLabel[r.state]}{r.code ? <> · <span className="font-mono">{r.code}</span></> : ''}{r.state === 'ready' && r.expiresAt ? ` · until ${dateIN(r.expiresAt)}` : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </Box>
    </div>
  );
}
