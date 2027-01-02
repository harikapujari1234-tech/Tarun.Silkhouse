import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  Package,
  RotateCcw,
  Truck,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Draw, Lotus } from '@/components/Ornaments';
import { RewardCard } from '@/components/Offers';
import { Empty, Framed, Spinner } from '@/components/ui';
import { get, post } from '@/lib/api';
import { dateIN, inr, statusLabel, waLink } from '@/lib/format';
import { useSeo } from '@/lib/hooks';
import { useLiveVersion } from '@/lib/live';
import type { PublicOrder, ReturnStatus } from '@/lib/types';
import { useBoot, useUI } from '@/store';

const ORDER_STEPS: { key: string; label: string; desc: string }[] = [
  { key: 'PLACED', label: 'Order Placed', desc: 'We have received your order.' },
  { key: 'PACKED', label: 'Packed', desc: 'Your saree is neatly folded & ready.' },
  { key: 'SHIPPED', label: 'Shipped', desc: 'Handed over to our delivery partner.' },
  { key: 'DELIVERED', label: 'Delivered', desc: 'Delivered to your shipping address.' },
];

const RETURN_REASONS = [
  'Damaged saree received',
  'Wrong saree received',
  'Defect or missing item',
  'Other',
];

const RETURN_FLOW = ['Requested', 'Reviewing', 'Approved', 'Replacement sent'];

export function Timeline({ order }: { order: PublicOrder }) {
  const toast = useUI((s) => s.toast);
  const ended = order.status === 'CANCELLED' || order.status === 'RETURNED';
  const at = (s: string) => order.events.find((e) => e.status === s)?.at;
  const noteFor = (s: string) => order.events.filter((e) => e.status === s && e.note).at(-1)?.note;
  const activeIdx = ORDER_STEPS.findIndex((s) => s.key === order.status);
  let reachedIdx = activeIdx;
  if (ended) {
    reachedIdx = 0;
    ORDER_STEPS.forEach((s, i) => {
      if (order.events.some((e) => e.status === s.key)) reachedIdx = i;
    });
  }

  const copyAwb = async (awb: string) => {
    try {
      await navigator.clipboard.writeText(awb);
      toast('Tracking number copied');
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="space-y-5">
      {/* Flipkart-style vertical progress tracker */}
      <ol className="relative space-y-0">
        {ORDER_STEPS.map((step, i) => {
          const done = i <= reachedIdx && (!ended || !!at(step.key));
          const isCurrent = !ended && i === activeIdx;
          const nextDone = i < ORDER_STEPS.length - 1 && i + 1 <= reachedIdx && (!ended || !!at(ORDER_STEPS[i + 1].key));
          const ts = at(step.key);
          return (
            <li key={step.key} className="relative flex gap-4 pb-6 last:pb-0">
              {i < ORDER_STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`absolute left-[13px] top-[28px] bottom-0 w-[2px] ${
                    nextDone ? 'bg-sage' : 'bg-line'
                  }`}
                />
              )}
              <span
                className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                  done
                    ? isCurrent
                      ? 'border-sage bg-sage text-white ring-4 ring-sage/20'
                      : 'border-sage bg-sage text-white'
                    : 'border-line bg-paper text-muted'
                }`}
              >
                {done ? <Check size={14} strokeWidth={2.8} /> : <span className="h-2 w-2 rounded-full bg-line" />}
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className={`text-[15px] ${done ? 'font-semibold text-ink' : 'text-muted'}`}>{step.label}</p>
                  {ts && (
                    <span className="text-[12px] text-muted">
                      {dateIN(ts, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-muted">
                  {noteFor(step.key) || (done ? step.desc : i === activeIdx + 1 ? 'Up next' : 'Pending')}
                </p>
              </div>
            </li>
          );
        })}

        {ended && (
          <li className="relative flex gap-4 pt-2">
            <span
              className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
                order.status === 'RETURNED'
                  ? 'border-gold bg-gold text-[#1B1612]'
                  : 'border-danger bg-danger text-white'
              }`}
            >
              {order.status === 'RETURNED' ? <RotateCcw size={13} /> : <XCircle size={14} />}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-[15px] font-semibold text-ink">{statusLabel[order.status]}</p>
              <p className="text-[13px] text-muted">
                {order.events.at(-1)?.note || (order.status === 'RETURNED' ? 'Order marked returned.' : 'Order cancelled.')}
              </p>
            </div>
          </li>
        )}
      </ol>

      {/* Prominent Courier Tracking Card */}
      {(order.courier || order.awb || order.trackingUrl) && (
        <div className="rounded-2xl border border-line bg-paper p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blush text-maroon">
                <Truck size={18} />
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Delivery partner</p>
                <p className="font-medium text-ink">{order.courier || 'Courier partner'}</p>
              </div>
            </div>
            {order.awb && (
              <button
                type="button"
                className="chip px-2.5 py-1 text-[12px]"
                onClick={() => void copyAwb(order.awb!)}
              >
                <Copy size={12} /> {order.awb}
              </button>
            )}
          </div>
          {order.trackingUrl ? (
            <a
              href={order.trackingUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-primary mt-3 flex w-full items-center justify-center gap-2 min-h-[42px] text-[14px]"
            >
              Track live on {order.courier || 'courier site'} <ExternalLink size={15} />
            </a>
          ) : (
            <p className="mt-2 text-[12px] text-muted">Tracking link will appear here once shared by our team.</p>
          )}
        </div>
      )}
    </div>
  );
}

export function ReturnPanel({
  order,
  phone,
  onUpdated,
}: {
  order: PublicOrder;
  phone?: string;
  onUpdated?: (status: ReturnStatus) => void;
}) {
  const toast = useUI((s) => s.toast);
  const rs = order.returnStatus;
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(RETURN_REASONS[0]);
  const [description, setDescription] = useState('');
  const [video, setVideo] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!rs) return null;

  // Already requested: show live Flipkart-style return/exchange status tracker.
  if (rs.claim) {
    const c = rs.claim;
    const declined = c.stage === 'Declined';
    const refunded = c.stage === 'Refunded';
    const steps = refunded ? ['Requested', 'Reviewing', 'Approved', 'Refunded'] : RETURN_FLOW;
    const idx = steps.indexOf(c.stage);
    return (
      <div className="card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-serif text-xl">
            <RotateCcw size={18} className="text-maroon" /> Return / Exchange Status
          </h3>
          <span
            className={`rounded-full px-3 py-1 text-[12px] font-medium ${
              declined
                ? 'bg-danger/10 text-danger'
                : c.stage === 'Replacement sent' || c.stage === 'Refunded' || c.stage === 'Approved'
                  ? 'bg-sage/20 text-ink'
                  : 'bg-gold/20 text-ink'
            }`}
          >
            {c.stage}
          </span>
        </div>

        {!declined ? (
          <ol className="mb-4 flex items-center justify-between gap-1">
            {steps.map((s, i) => {
              const done = i <= idx;
              return (
                <li key={s} className="flex flex-1 flex-col items-center text-center">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold ${
                      done ? 'bg-sage text-white' : 'bg-line text-muted'
                    }`}
                  >
                    {done ? <Check size={12} /> : i + 1}
                  </span>
                  <span className={`mt-1.5 text-[11px] leading-tight ${done ? 'font-medium text-ink' : 'text-muted'}`}>
                    {s}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mb-3 rounded-xl bg-danger/10 px-3 py-2 text-[13px] text-danger">
            This request could not be approved. Please check the note below or contact the store.
          </p>
        )}

        <dl className="space-y-2 border-t border-line pt-3 text-[13px]">
          {c.reason && (
            <div>
              <dt className="text-muted">Reason</dt>
              <dd className="font-medium text-ink">{c.reason}</dd>
            </div>
          )}
          {c.description && (
            <div>
              <dt className="text-muted">Your note</dt>
              <dd className="text-ink">{c.description}</dd>
            </div>
          )}
          {c.video && (
            <div>
              <a
                href={c.video}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-maroon underline underline-offset-2"
              >
                Submitted unboxing video <ExternalLink size={12} />
              </a>
            </div>
          )}
          {c.reply && (
            <div className="rounded-xl bg-blush p-3">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-maroon">Message from Tarun Silks</dt>
              <dd className="mt-1 text-ink">{c.reply}</dd>
            </div>
          )}
        </dl>
      </div>
    );
  }

  // Not yet delivered — show short note.
  if (order.status !== 'DELIVERED') {
    return null;
  }

  // Delivered but not eligible (paused or expired).
  if (!rs.eligible) {
    return (
      <div className="rounded-2xl border border-line bg-paper p-4 text-[13px] text-muted">
        <p className="font-medium text-ink">Return / Damage Exchange</p>
        <p className="mt-1">{rs.reason}</p>
        {rs.conditions && <p className="mt-2 text-[12px]">{rs.conditions}</p>}
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (rs.requireVideo && !/^https:\/\//i.test(video.trim())) {
      setErr('Please paste a valid https:// unboxing video link (e.g. Google Drive or YouTube unlisted).');
      return;
    }
    if (!agreed) {
      setErr('Please confirm the return conditions checkbox.');
      return;
    }
    setBusy(true);
    try {
      const r = await post<{ returnStatus: ReturnStatus }>('/orders/return-request', {
        number: order.number,
        phone: phone || undefined,
        reason,
        description: description.trim(),
        video: video.trim(),
        agreed: true,
      });
      toast('Return request submitted — we will review it shortly');
      setOpen(false);
      onUpdated?.(r.returnStatus);
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-serif text-xl">
            <RotateCcw size={18} className="text-maroon" /> Need a return or exchange?
          </h3>
          {rs.deadline && (
            <p className="text-[12px] text-muted">
              Eligible until {dateIN(rs.deadline, { day: 'numeric', month: 'short', year: 'numeric' })}
            </p>
          )}
        </div>
        {!open && (
          <button type="button" className="chip border-maroon text-maroon hover:bg-blush" onClick={() => setOpen(true)}>
            Request Return
          </button>
        )}
      </div>

      {rs.conditions && <p className="mt-2 text-[13px] text-muted">{rs.conditions}</p>}

      {open && (
        <form className="mt-4 space-y-3 border-t border-line pt-4" onSubmit={(e) => void submit(e)}>
          <label className="block">
            <span className="label">Reason</span>
            <select className="field" value={reason} onChange={(e) => setReason(e.target.value)}>
              {RETURN_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">
              Parcel-opening (unboxing) video link {rs.requireVideo ? '(required)' : '(optional)'}
            </span>
            <input
              type="url"
              className="field"
              placeholder="https://drive.google.com/… or https://youtu.be/…"
              value={video}
              onChange={(e) => setVideo(e.target.value)}
              required={rs.requireVideo}
            />
          </label>
          <label className="block">
            <span className="label">Describe the issue</span>
            <textarea
              className="field"
              rows={3}
              required
              minLength={5}
              maxLength={1500}
              placeholder="Tell us what happened with the saree…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <label className="flex items-start gap-2.5 text-[13px]">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-[rgb(var(--maroon))]"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
            />
            <span>I understand that returns and exchanges are approved only after verification under store conditions.</span>
          </label>
          {err && (
            <p role="alert" className="text-[13px] text-danger">
              {err}
            </p>
          )}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary min-h-[42px] flex-1" disabled={busy}>
              {busy ? <Spinner className="h-4 w-4" /> : 'Submit request'}
            </button>
            <button type="button" className="btn-ghost min-h-[42px] px-4" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function OrderSummary({ order }: { order: PublicOrder }) {
  return (
    <div className="card p-5">
      <ul className="divide-y divide-line">
        {order.items.map((it, i) => (
          <li key={i} className="flex gap-3 py-3">
            <div className="w-14 shrink-0">
              <Framed url={it.image} alt={it.name} sizes="56px" className="rounded-lg" />
            </div>
            <div className="flex-1 text-[14px]">
              <p className="font-medium">{it.name}</p>
              <p className="text-muted">
                {it.colourName} × {it.qty}
              </p>
            </div>
            <p className="text-[14px]">{inr((it.unitPrice + it.servicesFee) * it.qty)}</p>
          </li>
        ))}
      </ul>
      <dl className="mt-3 space-y-1.5 border-t border-line pt-3 text-[14px]">
        <div className="flex justify-between">
          <dt className="text-muted">Subtotal</dt>
          <dd>{inr(order.subtotal)}</dd>
        </div>
        {order.discount > 0 && (
          <div className="flex justify-between text-sage">
            <dt>Discount</dt>
            <dd>−{inr(order.discount)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt className="text-muted">Shipping</dt>
          <dd>{order.shipping ? inr(order.shipping) : 'Free'}</dd>
        </div>
        {order.codFee > 0 && (
          <div className="flex justify-between">
            <dt className="text-muted">COD fee</dt>
            <dd>{inr(order.codFee)}</dd>
          </div>
        )}
        {!!order.advance && <div className="flex justify-between"><dt>Advance paid online</dt><dd>{inr(order.advance)}</dd></div>}
        {!!order.advance && !!order.balance && !['CANCELLED','RETURNED'].includes(order.status) && <div className="flex justify-between"><dt>Due on delivery</dt><dd>{inr(order.balance)}</dd></div>}
        {order.giftWrap > 0 && (
          <div className="flex justify-between">
            <dt className="text-muted">Gift wrap</dt>
            <dd>{inr(order.giftWrap)}</dd>
          </div>
        )}
        <div className="flex justify-between pt-1 text-[16px] font-medium">
          <dt>Total ({order.paymentMethod === 'COD' ? 'cash on delivery' : 'paid'})</dt>
          <dd>{inr(order.total)}</dd>
        </div>
      </dl>
      {order.reward && <RewardCard reward={order.reward} />}
    </div>
  );
}

export function OrderConfirmed() {
  const { number = '' } = useParams();
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const wa = useBoot((b) => b.boot?.store.whatsapp);
  const liveVersion = useLiveVersion();
  useSeo('Order confirmed');
  useEffect(() => {
    let last: { number: string; key: string } | null = null;
    try {
      last = JSON.parse(sessionStorage.getItem('ts-last-order') ?? 'null');
    } catch {
      /* ignore */
    }
    if (!last || last.number !== number) return setErr('Open your order from the confirmation email, or track it with your phone number.');
    post<{ order: PublicOrder }>('/orders/confirmation', { number, idempotencyKey: last.key })
      .then((r) => setOrder(r.order))
      .catch((e) => {
        if (!order) setErr((e as Error).message);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [number, liveVersion]);

  if (err)
    return (
      <Empty
        title={`Order ${number}`}
        body={err}
        action={
          <Link to={`/track?order=${number}`} className="btn-primary">
            Track this order
          </Link>
        }
      />
    );
  if (!order)
    return (
      <div className="flex justify-center py-32">
        <Spinner />
      </div>
    );
  return (
    <div className="page-x max-w-3xl py-12 md:py-20">
      <div className="text-center">
        <Draw className="mx-auto mb-6 w-24 text-gold">
          <Lotus />
        </Draw>
        <p className="mb-2 inline-flex items-center gap-2 text-sage">
          <CheckCircle2 size={18} /> {order.paymentMethod === 'COD' ? 'Order placed' : 'Payment received'}
        </p>
        <h1 className="font-serif text-d-2">Thank you, {order.shipName.split(' ')[0]}.</h1>
        <p className="mx-auto mt-4 max-w-md text-muted">
          Order <strong className="text-ink">{order.number}</strong> is confirmed. A receipt is on its way to your email, and we will message you when it ships to {order.shipCity}.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {wa && wa !== '919999999999' && (
            <a className="btn-primary" href={waLink(wa, order.whatsappText)} target="_blank" rel="noreferrer">
              <MessageCircle size={18} /> Send order on WhatsApp
            </a>
          )}
          <Link to="/shop" className="btn-ghost">
            Continue shopping
          </Link>
        </div>
      </div>
      <div className="mt-14 grid gap-8 md:grid-cols-2">
        <div className="space-y-6">
          <h2 className="font-serif text-2xl">Order Status</h2>
          <Timeline order={order} />
        </div>
        <div>
          <h2 className="mb-4 font-serif text-2xl">Summary</h2>
          <OrderSummary order={order} />
        </div>
      </div>
    </div>
  );
}

export function Track() {
  const [params] = useSearchParams();
  const [num, setNum] = useState(params.get('order') ?? '');
  const [phone, setPhone] = useState('');
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const liveVersion = useLiveVersion();
  useSeo('Track your order');

  // Auto-refresh live tracking when admin updates status, courier link, or return review.
  useEffect(() => {
    if (!order || !phone || liveVersion === 0) return;
    get<{ order: PublicOrder }>(`/orders/track?number=${encodeURIComponent(order.number)}&phone=${encodeURIComponent(phone)}`)
      .then((r) => setOrder(r.order))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveVersion]);

  return (
    <div className="page-x max-w-3xl py-12 md:py-20">
      <h1 className="font-serif text-d-2">Track your order</h1>
      <p className="mt-3 text-muted">No account needed — use the order number from your email and the phone number you ordered with.</p>
      <form
        className="mt-8 grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          try {
            const r = await get<{ order: PublicOrder }>(`/orders/track?number=${encodeURIComponent(num.trim())}&phone=${encodeURIComponent(phone)}`);
            setOrder(r.order);
          } catch (e2) {
            setErr((e2 as Error).message);
            setOrder(null);
          } finally {
            setBusy(false);
          }
        }}
      >
        <input className="field uppercase" placeholder="Order number, e.g. TS261121-12345" value={num} onChange={(e) => setNum(e.target.value)} required aria-label="Order number" />
        <input className="field" placeholder="Mobile number" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required aria-label="Mobile number" />
        <button className="btn-primary" disabled={busy}>
          {busy ? <Spinner /> : <Package size={18} />} Track
        </button>
      </form>
      {err && <p className="mt-4 text-danger">{err}</p>}
      {order && (
        <div className="mt-12 space-y-8">
          <div className="grid gap-8 md:grid-cols-2">
            <div>
              <h2 className="mb-1 font-serif text-2xl">{order.number}</h2>
              <p className="mb-6 text-[14px] text-muted">Placed {dateIN(order.createdAt)}</p>
              <Timeline order={order} />
            </div>
            <OrderSummary order={order} />
          </div>
          <ReturnPanel
            order={order}
            phone={phone}
            onUpdated={(rs) => setOrder({ ...order, returnStatus: rs })}
          />
        </div>
      )}
    </div>
  );
}
