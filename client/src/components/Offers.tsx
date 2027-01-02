import { Copy, Gift, Tag } from 'lucide-react';
import type { ReactNode } from 'react';
import { dateIN, inr } from '@/lib/format';
import type { OrderReward, Quote } from '@/lib/types';
import { useBoot, useUI } from '@/store';

const Line = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
  <li className="flex items-start gap-2.5">
    <span className="mt-0.5 shrink-0 text-maroon dark:text-gold">{icon}</span>
    <span className="min-w-0">{children}</span>
  </li>
);

/** Offers on a saree page. Shows nothing while both offers are off. */
export function SareeOffers({ productId }: { productId?: string }) {
  const offers = useBoot((s) => s.boot?.offers);
  const reward = offers?.reward;
  const amount = (productId && reward?.amounts[productId]) || 0;
  const tiers = offers?.bulk ?? [];
  if (!amount && !tiers.length) return null;
  return (
    <section aria-label="Offers" className="mt-4 rounded-xl border border-gold/60 bg-gold/10 px-4 py-3 text-[14px]">
      <ul className="space-y-2.5">
        {!!amount && reward && (
          <Line icon={<Gift size={17} />}>
            <strong className="font-medium">Buy this saree and get {inr(amount)} off on your next order</strong>
            <span className="block text-[13px] text-muted">
              Your code arrives after delivery. Valid {reward.days} days{reward.minNext ? `, on orders of ${inr(reward.minNext)} or more` : ''}.
            </span>
          </Line>
        )}
        {tiers.map((t, i) => (
          <Line key={t.qty} icon={<Tag size={17} />}>
            Buy {t.qty}
            {i === tiers.length - 1 ? ' or more' : ''} sarees: <strong className="font-medium">{inr(t.amount)} off</strong>
          </Line>
        ))}
      </ul>
    </section>
  );
}

/** One short line above the phone's fixed Buy now bar. */
export function SareeOfferStrip({ productId }: { productId: string }) {
  const offers = useBoot((s) => s.boot?.offers);
  const amount = offers?.reward?.amounts[productId];
  const first = offers?.bulk[0];
  const text = amount ? `${inr(amount)} off on your next order` : first ? `Buy ${first.qty} sarees, get ${inr(first.amount)} off` : '';
  if (!text) return null;
  return (
    <p className="flex items-center justify-center gap-1.5 border-b border-line bg-gold/15 px-4 py-1.5 text-[12px] font-medium">
      {amount ? <Gift size={13} /> : <Tag size={13} />} {text}
    </p>
  );
}

/** What this bag has earned, and what one more saree would add. Amounts come from the server's quote. */
export function BagOffers({ quote }: { quote: Quote | null }) {
  if (!quote || (!quote.bulkNext && !quote.reward && !(quote.discount && quote.discountLabel))) return null;
  const { bulkNext: next, reward } = quote;
  return (
    <ul className="mt-4 space-y-2 rounded-xl border border-gold/60 bg-gold/10 px-4 py-3 text-[14px]" aria-live="polite">
      {!!quote.discount && quote.discountLabel && (
        <Line icon={<Tag size={16} />}>
          <strong className="font-medium">{inr(quote.discount)} off applied</strong> · {quote.discountLabel}
        </Line>
      )}
      {next && (
        <Line icon={<Tag size={16} />}>
          Add {next.add} more {next.add === 1 ? 'saree' : 'sarees'} to get <strong className="font-medium">{inr(next.amount)} off</strong>
        </Line>
      )}
      {reward && (
        <Line icon={<Gift size={16} />}>
          This order earns you <strong className="font-medium">{inr(reward.amount)} off</strong> on your next order
        </Line>
      )}
    </ul>
  );
}

/** The next-order reward on an order page. */
export function RewardCard({ reward: r }: { reward: OrderReward }) {
  const toast = useUI((s) => s.toast);
  const rule = r.minNext ? ` on an order of ${inr(r.minNext)} or more` : '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(r.code!);
      toast('Code copied');
    } catch {
      toast('Press and hold the code to copy it', 'error');
    }
  };
  return (
    <section aria-label="Next order reward" className="mt-4 rounded-xl border border-gold/60 bg-gold/10 p-4 text-[14px]">
      <p className="flex items-center gap-2 font-medium">
        <Gift size={17} className="text-maroon dark:text-gold" /> {inr(r.amount)} off on your next order
      </p>
      {r.state === 'pending' && <p className="mt-1 text-muted">Your code will appear here once this order is delivered. It works{rule || ' on any order'} for {r.days} days.</p>}
      {r.state === 'ready' && (
        <>
          <button type="button" onClick={() => void copy()} className="mt-3 flex w-full items-center justify-between gap-3 rounded-lg border border-dashed border-maroon/50 bg-paper px-4 py-2.5">
            <span className="select-all font-mono text-[17px] tracking-wider">{r.code}</span>
            <span className="flex items-center gap-1.5 text-[13px] text-maroon dark:text-gold"><Copy size={14} /> Copy</span>
          </button>
          <p className="mt-2 text-muted">Enter it at checkout{rule}. One use{r.expiresAt ? `, until ${dateIN(r.expiresAt)}` : ''}.</p>
        </>
      )}
      {r.state === 'used' && <p className="mt-1 text-muted">You have used this reward.</p>}
      {r.state === 'expired' && <p className="mt-1 text-muted">This reward expired{r.expiresAt ? ` on ${dateIN(r.expiresAt)}` : ''}.</p>}
    </section>
  );
}
