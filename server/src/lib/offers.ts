import crypto from 'node:crypto';
import { z } from 'zod';
import { Prisma, prisma } from '../db.ts';
import { badRequest } from './errors.ts';

/**
 * Two offers, edited in Admin → Discounts. All amounts are in paise.
 *  - reward: buying a chosen saree earns money off the customer's next order.
 *  - bulk:   buying several sarees in one order takes an amount off that order.
 */
const offersSchema = z.object({
  reward: z.object({
    enabled: z.boolean(),
    items: z.array(z.object({ productId: z.string().min(1).max(64), amount: z.number().int().min(100).max(10_000_000) })).max(1000),
    minNext: z.number().int().min(0).max(100_000_000),
    days: z.number().int().min(1).max(730),
  }),
  bulk: z.object({
    enabled: z.boolean(),
    tiers: z.array(z.object({ qty: z.number().int().min(2).max(50), amount: z.number().int().min(100).max(10_000_000) })).max(6),
  }),
});
export type Offers = z.infer<typeof offersSchema>;

const KEY = 'offers';
const off: Offers = { reward: { enabled: false, items: [], minNext: 0, days: 90 }, bulk: { enabled: false, tiers: [] } };
const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const json = (value: unknown) => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

/** Both offers are off until the store saves them. A damaged row also counts as off, so checkout keeps working. */
export async function getOffers(): Promise<Offers> {
  const row = await prisma.setting.findUnique({ where: { key: KEY } });
  const r = offersSchema.safeParse(json(row?.value));
  return r.success ? r.data : structuredClone(off);
}

export async function saveOffers(input: unknown): Promise<Offers> {
  const r = offersSchema.safeParse(input);
  if (!r.success) throw badRequest('Check the amounts, number of sarees and days, then save again.', 'validation', r.error.flatten());
  const offers = r.data;
  const { reward, bulk } = offers;
  if (new Set(reward.items.map((i) => i.productId)).size !== reward.items.length) throw badRequest('A saree is listed twice in the next-order reward.');
  if (reward.enabled && !reward.items.length) throw badRequest('Add at least one saree before turning on the next-order reward.');
  if (bulk.enabled && !bulk.tiers.length) throw badRequest('Add at least one amount before turning on Buy more, save more.');
  bulk.tiers.sort((a, b) => a.qty - b.qty);
  bulk.tiers.forEach((t, i) => {
    const before = bulk.tiers[i - 1];
    if (before?.qty === t.qty) throw badRequest(`${t.qty} sarees is listed twice.`);
    if (before && before.amount >= t.amount) throw badRequest(`${t.qty} sarees must give more off than ${before.qty} sarees.`);
  });
  await prisma.setting.upsert({ where: { key: KEY }, create: { key: KEY, value: offers }, update: { value: offers } });
  return offers;
}

/** What shoppers may see. Anything switched off is left out. */
export function publicOffers(o: Offers) {
  return {
    bulk: o.bulk.enabled ? o.bulk.tiers : [],
    reward: o.reward.enabled
      ? { amounts: Object.fromEntries(o.reward.items.map((i) => [i.productId, i.amount])), minNext: o.reward.minNext, days: o.reward.days }
      : null,
  };
}

/** The amount this many sarees earn, and the next level up. */
export function bulkFor(o: Offers, qty: number) {
  const tiers = o.bulk.enabled ? o.bulk.tiers : [];
  const current = tiers.filter((t) => t.qty <= qty).at(-1) ?? null;
  const next = tiers.find((t) => t.qty > qty) ?? null;
  return { current, next: next ? { add: next.qty - qty, amount: next.amount } : null };
}

/** One reward per order: the highest amount among its sarees. */
export function rewardFor(o: Offers, productIds: string[]) {
  if (!o.reward.enabled) return null;
  const amount = Math.max(0, ...o.reward.items.filter((i) => productIds.includes(i.productId)).map((i) => i.amount));
  return amount ? { amount, minNext: o.reward.minNext, days: o.reward.days } : null;
}
export type Reward = NonNullable<ReturnType<typeof rewardFor>>;

// ---- Reward codes
/** Store codes can't start with this, so a reward code is always recognisable. */
export const REWARD_PREFIX = 'NEXT-';
export const isRewardCode = (code: string | null | undefined) => !!code?.startsWith(REWARD_PREFIX);
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const newCode = () => REWARD_PREFIX + Array.from({ length: 8 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
const rewardKey = (orderId: string) => 'reward:' + orderId;
type Saved = Reward & { code?: string; expiresAt?: string };
type Tx = Prisma.TransactionClient;

/** Remembers what the customer was promised, so later changes in the admin don't alter it. */
export async function promiseReward(tx: Tx, orderId: string, reward: Reward) {
  await tx.setting.create({ data: { key: rewardKey(orderId), value: reward } });
}

/** Call when the order is delivered: creates the customer's one-time code. */
export async function issueReward(tx: Tx, orderId: string) {
  const row = await tx.setting.findUnique({ where: { key: rewardKey(orderId) } });
  const saved = json(row?.value) as Saved | null;
  if (!saved || saved.code) return;
  const code = newCode();
  const expiresAt = new Date(Date.now() + saved.days * 86_400_000);
  await tx.coupon.create({ data: { code, type: 'FLAT', value: saved.amount, minCart: saved.minNext, usageLimit: 1, expiresAt } });
  await tx.setting.update({ where: { key: rewardKey(orderId) }, data: { value: { ...saved, code, expiresAt: expiresAt.toISOString() } } });
}

/** Call when a delivered order is returned: its reward can no longer be used. */
export async function withdrawReward(tx: Tx, orderId: string) {
  const row = await tx.setting.findUnique({ where: { key: rewardKey(orderId) } });
  const code = (json(row?.value) as Saved | null)?.code;
  if (code) await tx.coupon.updateMany({ where: { code }, data: { isActive: false } });
}

export type RewardView = { amount: number; minNext: number; days: number; state: 'pending' | 'ready' | 'used' | 'expired'; code?: string; expiresAt?: string };

/** The reward to show on each order. Unpaid, cancelled and returned orders have none. */
export async function rewardsFor(orders: { id: string; status: string }[]): Promise<Map<string, RewardView>> {
  const live = orders.filter((o) => !['PENDING_PAYMENT', 'CANCELLED', 'RETURNED'].includes(o.status));
  const views = new Map<string, RewardView>();
  if (!live.length) return views;
  const rows = await prisma.setting.findMany({ where: { key: { in: live.map((o) => rewardKey(o.id)) } } });
  const saved = new Map(rows.map((r) => [r.key, json(r.value) as Saved | null]));
  const codes = [...saved.values()].flatMap((s) => (s?.code ? [s.code] : []));
  const coupons = new Map((codes.length ? await prisma.coupon.findMany({ where: { code: { in: codes } } }) : []).map((c) => [c.code, c]));
  for (const o of live) {
    const s = saved.get(rewardKey(o.id));
    if (!s) continue;
    const base = { amount: s.amount, minNext: s.minNext, days: s.days };
    if (!s.code) {
      views.set(o.id, { ...base, state: 'pending' });
      continue;
    }
    const c = coupons.get(s.code);
    if (!c || !c.isActive) continue;
    const state = c.usedCount > 0 ? 'used' : c.expiresAt && c.expiresAt < new Date() ? 'expired' : 'ready';
    views.set(o.id, { ...base, state, code: s.code, expiresAt: c.expiresAt?.toISOString() });
  }
  return views;
}

/** One sentence for emails. */
export function rewardText(r: RewardView) {
  const rule = r.minNext ? ` on an order of ${rupees(r.minNext)} or more` : '';
  if (r.state === 'pending') return `You earned ${rupees(r.amount)} off your next order${rule}. Your code will be on your order page once this order is delivered.`;
  if (r.state !== 'ready') return '';
  const until = r.expiresAt ? ` Use it by ${new Date(r.expiresAt).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })}.` : '';
  return `Here is ${rupees(r.amount)} off your next order${rule}. Enter code <strong>${r.code}</strong> at checkout.${until}`;
}
