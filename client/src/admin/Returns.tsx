import { Check, ExternalLink, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Spinner } from '@/components/ui';
import { get, put } from '@/lib/api';
import { dateIN, inr, statusLabel, waLink } from '@/lib/format';
import { useUI } from '@/store';
import { Box, Field, PageHead, Toggle } from './kit';

const STAGES = ['Requested', 'Reviewing', 'Approved', 'Declined', 'Replacement sent', 'Refunded'] as const;

type Policy = {
  enabled: boolean;
  windowDays: number;
  requireVideo: boolean;
  conditions: string;
};

type ReturnRow = {
  orderId: string;
  orderNumber: string;
  customerName: string;
  phone: string;
  email: string;
  city: string;
  total: number;
  orderStatus: string;
  paymentMethod: string;
  itemsCount: number;
  orderDate: string;
  stage: (typeof STAGES)[number];
  notes: string;
  reply: string;
  video: string;
  reason: string;
  description: string;
  requestedBy: string;
  requestedAt: string;
  updatedAt: string;
};

const badge = (s: string) =>
  `rounded-full px-2.5 py-1 text-[12px] font-medium ${
    s === 'Declined'
      ? 'bg-danger/10 text-danger'
      : s === 'Approved' || s === 'Replacement sent' || s === 'Refunded'
        ? 'bg-sage/20 text-ink'
        : 'bg-gold/20 text-ink'
  }`;

export default function ReturnsPage() {
  const toast = useUI((s) => s.toast);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [policy, setPolicy] = useState<Policy>({
    enabled: true,
    windowDays: 7,
    requireVideo: true,
    conditions: '',
  });
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [items, setItems] = useState<ReturnRow[]>([]);
  const [filter, setFilter] = useState<string>('ALL');
  const [drafts, setDrafts] = useState<Record<string, { stage: string; reply: string; notes: string; video: string }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = () => {
    setErr('');
    get<{ policy: Policy; items: ReturnRow[] }>('/admin/returns')
      .then((r) => {
        setPolicy(r.policy);
        setItems(r.items);
        const map: typeof drafts = {};
        for (const it of r.items) {
          map[it.orderId] = { stage: it.stage, reply: it.reply || '', notes: it.notes || '', video: it.video || '' };
        }
        setDrafts(map);
      })
      .catch((e) => setErr((e as Error).message || 'Could not load returns'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const savePolicy = async () => {
    setSavingPolicy(true);
    try {
      const r = await put<{ policy: Policy }>('/admin/returns/policy', policy);
      setPolicy(r.policy);
      toast('Return settings saved — live on storefront');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setSavingPolicy(false);
    }
  };

  const saveClaim = async (orderId: string, override?: Partial<{ stage: string; reply: string }>) => {
    const d = { ...drafts[orderId], ...override };
    setBusyId(orderId);
    try {
      await put(`/admin/orders/${orderId}/exchange`, d);
      toast(`Return claim updated to ${d.stage}`);
      load();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <Spinner />;
  if (err) {
    return (
      <div className="card p-6 text-center">
        <p className="text-danger">{err}</p>
        <button
          className="btn-primary mt-4"
          onClick={() => {
            setLoading(true);
            load();
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  const pending = items.filter((i) => i.stage === 'Requested' || i.stage === 'Reviewing').length;
  const approved = items.filter((i) => i.stage === 'Approved').length;
  const completed = items.filter((i) => i.stage === 'Replacement sent' || i.stage === 'Refunded').length;
  const declined = items.filter((i) => i.stage === 'Declined').length;
  const visible = filter === 'ALL' ? items : items.filter((i) => i.stage === filter);

  return (
    <div className="space-y-6">
      <PageHead
        title="Returns & Exchanges"
        sub="Approve or decline customer return claims and control return eligibility rules."
      />

      <Box title="Return Settings">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Toggle
              label="Accept customer return / exchange requests"
              checked={policy.enabled}
              onChange={(enabled) => setPolicy({ ...policy, enabled })}
            />
            <Toggle
              label="Require unboxing video link"
              checked={policy.requireVideo}
              onChange={(requireVideo) => setPolicy({ ...policy, requireVideo })}
            />
          </div>
          <Field label="Eligibility window (days after delivery)">
            <input
              type="number"
              min={1}
              max={30}
              className="field"
              value={policy.windowDays}
              onChange={(e) => setPolicy({ ...policy, windowDays: Math.min(30, Math.max(1, Number(e.target.value) || 7)) })}
            />
          </Field>
        </div>
        <div className="mt-3">
          <Field label="Conditions shown to customers">
            <textarea
              className="field"
              rows={2}
              maxLength={500}
              value={policy.conditions}
              onChange={(e) => setPolicy({ ...policy, conditions: e.target.value })}
            />
          </Field>
        </div>
        <button className="btn-primary mt-4 min-h-[42px] px-5" disabled={savingPolicy} onClick={() => void savePolicy()}>
          {savingPolicy ? 'Saving…' : 'Save settings'}
        </button>
      </Box>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          ['Total claims', items.length],
          ['Pending review', pending],
          ['Approved', approved],
          ['Completed', completed],
          ['Declined', declined],
        ].map(([label, val]) => (
          <div key={String(label)} className="card p-4">
            <p className="text-[13px] text-muted">{label}</p>
            <p className="mt-1 font-serif text-[1.9rem] leading-tight">{val}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {['ALL', ...STAGES].map((s) => (
          <button key={s} className="chip" aria-pressed={filter === s} onClick={() => setFilter(s)}>
            {s === 'ALL' ? `All (${items.length})` : `${s} (${items.filter((i) => i.stage === s).length})`}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <Box>
          <p className="py-6 text-center text-muted">
            {items.length === 0 ? 'No return or exchange requests yet.' : 'No requests in this stage.'}
          </p>
        </Box>
      ) : (
        <div className="space-y-4">
          {visible.map((r) => {
            const d = drafts[r.orderId] ?? { stage: r.stage, reply: r.reply, notes: r.notes, video: r.video };
            const setD = (patch: Partial<typeof d>) =>
              setDrafts((prev) => ({ ...prev, [r.orderId]: { ...d, ...patch } }));
            return (
              <Box key={r.orderId}>
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/admin/orders/${r.orderId}`} className="font-serif text-xl hover:text-maroon hover:underline">
                        {r.orderNumber}
                      </Link>
                      <span className={badge(r.stage)}>{r.stage}</span>
                      <span className="rounded-full bg-blush px-2.5 py-0.5 text-[12px] text-muted">
                        Order: {statusLabel[r.orderStatus]}
                      </span>
                    </div>
                    <p className="mt-1 text-[14px] text-muted">
                      {r.customerName} · {r.city} · {r.phone} · {inr(r.total)} ({r.paymentMethod === 'COD' ? 'COD' : 'Online'})
                    </p>
                    {r.requestedAt && (
                      <p className="text-[12px] text-muted">
                        Requested {dateIN(r.requestedAt, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      className="chip"
                      href={waLink(
                        `91${r.phone}`,
                        `Hello ${r.customerName.split(' ')[0]}, regarding your return/exchange request for order ${r.orderNumber}.`,
                      )}
                      target="_blank"
                      rel="noreferrer"
                    >
                      WhatsApp
                    </a>
                    <Link className="chip" to={`/admin/orders/${r.orderId}`}>
                      Open order
                    </Link>
                  </div>
                </div>

                {(r.reason || r.description || r.video) && (
                  <div className="mb-4 rounded-xl bg-blush/70 p-3 text-[14px]">
                    {r.reason && (
                      <p>
                        <strong>Reason:</strong> {r.reason}
                      </p>
                    )}
                    {r.description && <p className="mt-1">{r.description}</p>}
                    {r.video && (
                      <a
                        href={r.video}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex items-center gap-1.5 font-medium text-maroon underline underline-offset-2"
                      >
                        Watch unboxing video <ExternalLink size={14} />
                      </a>
                    )}
                  </div>
                )}

                <div className="grid gap-3 md:grid-cols-3">
                  <Field label="Stage">
                    <select className="field" value={d.stage} onChange={(e) => setD({ stage: e.target.value })}>
                      {STAGES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Reply shown to customer">
                    <input
                      className="field"
                      placeholder="Visible on Track Order page…"
                      value={d.reply}
                      onChange={(e) => setD({ reply: e.target.value })}
                    />
                  </Field>
                  <Field label="Internal notes (private)">
                    <input
                      className="field"
                      placeholder="Verification notes…"
                      value={d.notes}
                      onChange={(e) => setD({ notes: e.target.value })}
                    />
                  </Field>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-primary min-h-[38px] px-4 text-[13px]"
                    disabled={busyId === r.orderId}
                    onClick={() => void saveClaim(r.orderId)}
                  >
                    {busyId === r.orderId ? 'Saving…' : 'Save update'}
                  </button>
                  {r.stage !== 'Approved' && (
                    <button
                      type="button"
                      className="chip border-sage text-ink hover:bg-sage/15"
                      disabled={busyId === r.orderId}
                      onClick={() => void saveClaim(r.orderId, { stage: 'Approved' })}
                    >
                      <Check size={14} /> Approve
                    </button>
                  )}
                  {r.stage !== 'Declined' && (
                    <button
                      type="button"
                      className="chip border-danger/40 text-danger hover:bg-danger/10"
                      disabled={busyId === r.orderId}
                      onClick={() => void saveClaim(r.orderId, { stage: 'Declined' })}
                    >
                      <X size={14} /> Decline
                    </button>
                  )}
                </div>
              </Box>
            );
          })}
        </div>
      )}
    </div>
  );
}
