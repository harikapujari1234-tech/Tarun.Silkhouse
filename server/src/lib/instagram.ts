import { z } from 'zod';
import { prisma } from '../db.ts';

export const INSTAGRAM_KEY = 'instagram_feed';
export const DEFAULT_INSTAGRAM_TITLE = 'Follow us on Instagram';
export const DEFAULT_INSTAGRAM_SUBTITLE = 'Join our community for daily inspiration and a closer look at our creations';
export const DEFAULT_INSTAGRAM_BUTTON = 'Visit Instagram';

const safeMediaUrl = z
  .string()
  .trim()
  .max(1024)
  .refine(
    (v) =>
      /^(\/(uploads|meena|boutique|kanchipattu|vintage|muhurtham|soft-silks|uppada-pattu)\/|https:\/\/)/i.test(v) &&
      !v.includes('..'),
    'Upload a valid photo or video file',
  );

const optionalMediaUrl = z.union([z.literal(''), safeMediaUrl]).default('');

const optionalHttpsUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => !v || /^https:\/\/[^\s]+$/i.test(v), 'Use a full https:// link')
  .default('');

export const instagramItemSchema = z.object({
  id: z.string().trim().min(1).max(80),
  kind: z.enum(['photo', 'reel', 'carousel']).default('photo'),
  url: safeMediaUrl,
  poster: optionalMediaUrl,
  caption: z.string().trim().max(300).default(''),
  link: optionalHttpsUrl,
  likes: z.number().int().min(0).max(100_000_000).default(0),
  enabled: z.boolean().default(true),
});

export const instagramSchema = z
  .object({
    title: z.string().trim().min(1).max(80).default(DEFAULT_INSTAGRAM_TITLE),
    subtitle: z.string().trim().max(180).default(DEFAULT_INSTAGRAM_SUBTITLE),
    buttonText: z.string().trim().min(1).max(40).default(DEFAULT_INSTAGRAM_BUTTON),
    profileUrl: optionalHttpsUrl,
    items: z.array(instagramItemSchema).max(30).default([]),
  })
  .refine((cfg) => new Set(cfg.items.map((i) => i.id)).size === cfg.items.length, 'Duplicate Instagram post IDs');

export type InstagramItem = z.infer<typeof instagramItemSchema>;
export type InstagramConfig = z.infer<typeof instagramSchema>;

export const defaultInstagramConfig: InstagramConfig = {
  title: DEFAULT_INSTAGRAM_TITLE,
  subtitle: DEFAULT_INSTAGRAM_SUBTITLE,
  buttonText: DEFAULT_INSTAGRAM_BUTTON,
  profileUrl: '',
  items: [],
};

export async function getInstagramConfig(): Promise<InstagramConfig> {
  const row = await prisma.setting.findUnique({ where: { key: INSTAGRAM_KEY } });
  const parsed = instagramSchema.safeParse(row?.value ?? {});
  return parsed.success ? parsed.data : defaultInstagramConfig;
}

export async function getPublicInstagram() {
  const cfg = await getInstagramConfig();
  return {
    title: cfg.title,
    subtitle: cfg.subtitle,
    buttonText: cfg.buttonText,
    profileUrl: cfg.profileUrl,
    configured: cfg.items.length > 0,
    items: cfg.items.filter((i) => i.enabled),
  };
}

export async function adjustInstagramLike(itemId: string, delta: 1 | -1): Promise<{ id: string; likes: number } | null> {
  return prisma.$transaction(async (tx) => {
    const row = await tx.setting.findUnique({ where: { key: INSTAGRAM_KEY } });
    const parsed = instagramSchema.safeParse(row?.value ?? {});
    if (!parsed.success) return null;
    const idx = parsed.data.items.findIndex((i) => i.id === itemId && i.enabled);
    if (idx < 0) return null;
    const nextLikes = Math.max(0, parsed.data.items[idx].likes + delta);
    const items = parsed.data.items.map((item, i) => (i === idx ? { ...item, likes: nextLikes } : item));
    const value = { ...parsed.data, items };
    await tx.setting.upsert({
      where: { key: INSTAGRAM_KEY },
      create: { key: INSTAGRAM_KEY, value },
      update: { value },
    });
    return { id: itemId, likes: nextLikes };
  });
}
