import { z } from 'zod';
import { prisma } from '../db.ts';
import { cardInclude, toCard } from './serialize.ts';

export const BEST_SELLERS_KEY = 'best_sellers';
const ORDER_BASED_LIMIT = 8;

export const bestSellersSchema = z.object({
  /** On: show the admin's picks. Off: show what customers ordered most. */
  enabled: z.boolean().default(false),
  productIds: z
    .array(z.string().min(1).max(80))
    .max(24)
    .default([])
    .transform((ids) => [...new Set(ids)]),
});

export type BestSellersConfig = z.infer<typeof bestSellersSchema>;

export async function getBestSellersConfig(): Promise<BestSellersConfig> {
  const row = await prisma.setting.findUnique({ where: { key: BEST_SELLERS_KEY } });
  const parsed = bestSellersSchema.safeParse(row?.value ?? {});
  return parsed.success ? parsed.data : { enabled: false, productIds: [] };
}

/** Cards for the given sarees in the given order, leaving out hidden and sold-out ones. */
async function availableCards(ids: string[]) {
  if (!ids.length) return [];
  const rows = await prisma.product.findMany({
    where: { id: { in: ids }, isActive: true, colours: { some: { stock: { gt: 0 } } } },
    include: cardInclude,
  });
  return rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)).map(toCard);
}

export async function getOrderedBestSellers() {
  const sales = await prisma.orderItem.groupBy({
    by: ['productId'],
    where: { productId: { not: null }, order: { status: { in: ['PLACED', 'PACKED', 'SHIPPED', 'DELIVERED'] } } },
    _sum: { qty: true },
    orderBy: { _sum: { qty: 'desc' } },
    take: 50,
  });
  return (await availableCards(sales.map((v) => v.productId!))).slice(0, ORDER_BASED_LIMIT);
}

export async function getPublicBestSellers() {
  const config = await getBestSellersConfig();
  const picks = config.enabled ? await availableCards(config.productIds) : [];
  // If no pick can be shown, fall back to real sales instead of leaving the section empty.
  return { items: picks.length ? picks : await getOrderedBestSellers() };
}
