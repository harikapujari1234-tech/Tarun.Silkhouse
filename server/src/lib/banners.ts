import { z } from 'zod';
import { prisma } from '../db.ts';
const picture = z
  .string()
  .max(1024)
  .regex(/^$|^\/boutique\/[a-z-]+\.webp$|^\/uploads\/[a-zA-Z0-9_./-]+$/)
  .refine((v) => !v.includes('..'));
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const date = z.union([z.literal(''), z.string().datetime()]);
export const banners = z
  .array(
    z
      .object({
        id: z.string().min(1).max(80),
        name: z.string().trim().min(1).max(70),
        mode: z.enum(['image', 'custom']),
        desktop: picture,
        mobile: picture,
        headline: z.string().max(45),
        kicker: z.string().max(38),
        body: z.string().max(90),
        button: z.string().max(26),
        offer: z.string().max(24),
        bg: color,
        ink: color,
        accent: color,
        target: z
          .string()
          .max(150)
          .regex(/^\/(shop(\?sale=1|\?sort=new)?|(collections|edits)\/[a-z0-9_-]+)$/i),
        code: z.string().max(40),
        start: date,
        end: date,
        enabled: z.boolean(),
      })
      .refine(
        (b) => (b.mode === 'custom' ? !!b.headline.trim() && !!b.button.trim() : !!b.desktop),
        'Add a desktop image or complete the headline and button',
      )
      .refine((b) => !b.start || !b.end || b.start < b.end, 'End must follow start'),
  )
  .refine((list) => new Set(list.map((b) => b.id)).size === list.length);
export async function activeBanners() {
  const row = await prisma.homeSection.findUnique({ where: { id: 'store-banners' } });
  const now = new Date(),
    stamp = now.toISOString();
  const active = banners
    .parse(row?.data ?? [])
    .filter((b) => b.enabled && (!b.start || b.start <= stamp) && (!b.end || b.end > stamp));
  const codes = active.map((b) => b.code).filter(Boolean);
  const coupons = codes.length ? await prisma.coupon.findMany({ where: { code: { in: codes }, isActive: true } }) : [];
  return active
    .filter(
      (b) =>
        !b.code ||
        coupons.some(
          (c) =>
            c.code === b.code &&
            (!c.expiresAt || c.expiresAt > now) &&
            (c.usageLimit === null || c.usedCount < c.usageLimit),
        ),
    )
    .map(({ name, ...b }) => b);
}
