import { z } from 'zod';
import { prisma } from '../db.ts';
import { cardInclude, toCard } from './serialize.ts';

export const TRENDING_KEY = 'most_trending';
export const DEFAULT_TRENDING_TITLE = 'Most Trending';
export const DEFAULT_TRENDING_SUBTITLE = 'Handpicked favourites loved by our customers';

export const trendingSchema = z.object({
  title: z.string().trim().min(1, 'Enter a section title').max(80).default(DEFAULT_TRENDING_TITLE),
  subtitle: z.string().trim().max(160).default(DEFAULT_TRENDING_SUBTITLE),
  productIds: z
    .array(z.string().min(1).max(80))
    .max(48)
    .default([])
    .transform((ids) => [...new Set(ids)]),
});

export type TrendingConfig = z.infer<typeof trendingSchema>;

export async function getTrendingConfig(): Promise<TrendingConfig> {
  const row = await prisma.setting.findUnique({ where: { key: TRENDING_KEY } });
  const parsed = trendingSchema.safeParse(row?.value ?? {});
  return parsed.success
    ? parsed.data
    : { title: DEFAULT_TRENDING_TITLE, subtitle: DEFAULT_TRENDING_SUBTITLE, productIds: [] };
}

export async function getPublicTrending() {
  const config = await getTrendingConfig();
  if (!config.productIds.length) {
    return { title: config.title, subtitle: config.subtitle, configured: false, items: [] };
  }
  const rows = await prisma.product.findMany({
    where: { id: { in: config.productIds }, isActive: true },
    include: cardInclude,
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const items = config.productIds
    .map((id) => byId.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .map(toCard);
  return { title: config.title, subtitle: config.subtitle, configured: true, items };
}
