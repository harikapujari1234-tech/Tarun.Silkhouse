import { z } from 'zod';
import { prisma } from '../db.ts';

/** Store-wide settings, editable in Admin → Settings. Stored as one JSON row per key. */
export const storeSettingsSchema = z.object({
  offer: z
    .object({
      enabled: z.boolean(),
      name: z.string().max(70),
      collection: z.string(),
      minQty: z.number().int().min(1).max(100),
      percent: z.number().min(1).max(95),
      firstOnly: z.boolean(),
      start: z.string().datetime(),
      end: z.string().datetime(),
    })
    .refine((v) => v.start < v.end)
    .optional(),
  favicon: z
    .string()
    .regex(/^$|^\/uploads\//)
    .default(''),
  layout: z
    .array(
      z.enum([
        'Collections',
        'Banner',
        'Gallery',
        'Benefits',
        'New arrivals',
        'Best sellers',
        'Community',
        'Newsletter',
      ]),
    )
    .length(8)
    .refine((a) => new Set(a).size === 8)
    .default([
      'Collections',
      'Banner',
      'Gallery',
      'Benefits',
      'New arrivals',
      'Best sellers',
      'Community',
      'Newsletter',
    ]),
  maintenance: z.boolean().default(false),
  accent: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#701830'),
  font: z.enum(['Default', 'Georgia', 'Arial']).default('Default'),
  card: z.enum(['Classic', 'Soft', 'Minimal']).default('Classic'),
  storeName: z.string().default('Tarun Silks'),
  tagline: z.string().default('Six yards of poetry'),
  email: z.string().default('hello@tarunsilks.in'),
  whatsapp: z.string().default('919999999999'),
  phone: z.string().default('+91 99999 99999'),
  instagram: z.string().default('tarunsilks'),
  facebook: z.string().default(''),
  youtube: z.string().default(''),
  address: z.string().default(''),
  mapUrl: z.string().default(''),
  gstin: z.string().default(''),
  logoUrl: z.string().default(''),
  installPrompt: z.boolean().default(true),
  welcomeEnabled: z.boolean().default(false),
  welcomeTitle: z.string().trim().max(70).default(''),
  welcomeText: z.string().trim().max(400).default(''),
  announcement: z.string().default('Free prepaid shipping  ·  Damage exchanges after verification'),
  announcementVisible: z.boolean().default(true),
  gaId: z.string().default(''),
  metaPixelId: z.string().default(''),
});

export const shippingSettingsSchema = z.object({
  useZones: z.boolean().default(false),
  freeShippingAbove: z.number().int().nonnegative().default(299900), // paise
  defaultRate: z.number().int().nonnegative().default(9900),
  /** Zones matched by pincode prefix (longest prefix wins). */
  zones: z
    .array(
      z.object({
        name: z.string(),
        prefixes: z.array(z.string().regex(/^\d{1,6}$/)),
        rate: z.number().int().min(0),
        days: z.number().int(),
      }),
    )
    .default([
      { name: 'Telangana & AP', prefixes: ['50', '51', '52', '53'], rate: 4900, days: 2 },
      {
        name: 'South India',
        prefixes: ['56', '57', '58', '59', '60', '61', '62', '63', '64', '67', '68', '69'],
        rate: 7900,
        days: 4,
      },
      { name: 'Metros', prefixes: ['11', '40', '41', '70'], rate: 9900, days: 5 },
      { name: 'North East', prefixes: ['78', '79'], rate: 14900, days: 8 },
    ]),
  defaultDays: z.number().int().default(6),
  giftWrapPrice: z.number().int().default(9900),
  /** Prices include GST; this rate is only shown on invoices. */
  gstPercent: z.number().default(5),
});

export const codSettingsSchema = z.object({
  enabled: z.boolean().default(true),
  advancePercent: z.number().int().min(1).max(99).default(20),
  excluded: z.array(z.string()).default([]),
  fee: z.number().int().min(0).default(50000),
  maxOrder: z.number().int().default(1500000), // ₹15,000
  blockedPrefixes: z.array(z.string()).default(['79', '19']),
});

const schemas = {
  store: storeSettingsSchema,
  shipping: shippingSettingsSchema,
  cod: codSettingsSchema,
} as const;
export type SettingKey = keyof typeof schemas;
export type Settings = { [K in SettingKey]: z.infer<(typeof schemas)[K]> };

let cache: { at: number; value: Settings } | null = null;

export async function getSettings(): Promise<Settings> {
  if (cache && Date.now() - cache.at < 30_000) return cache.value;
  const rows = await prisma.setting.findMany({ where: { key: { in: Object.keys(schemas) } } });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const value = {
    store: storeSettingsSchema.parse(map.get('store') ?? {}),
    shipping: shippingSettingsSchema.parse(map.get('shipping') ?? {}),
    cod: codSettingsSchema.parse(map.get('cod') ?? {}),
  };
  cache = { at: Date.now(), value };
  return value;
}

export const settingsInput = z.object(schemas).strict();

export async function saveAllSettings(values: Settings) {
  await prisma.$transaction(async tx => {
    for (const key of Object.keys(schemas) as SettingKey[]) {
      const value = values[key] as object;
      await tx.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
    }
  });
  cache = null;
}

export async function saveSetting<K extends SettingKey>(key: K, value: unknown): Promise<Settings[K]> {
  const parsed = schemas[key].parse(value) as Settings[K];
  await prisma.setting.upsert({
    where: { key },
    create: { key, value: parsed as object },
    update: { value: parsed as object },
  });
  cache = null;
  return parsed;
}

export function zoneFor(pincode: string, s: Settings['shipping']) {
  let best: { rate: number; days: number; name: string } | null = null;
  let bestLen = 0;
  for (const z of s.zones) {
    for (const p of z.prefixes) {
      if (pincode.startsWith(p) && p.length > bestLen) {
        best = z;
        bestLen = p.length;
      }
    }
  }
  return best ?? { rate: s.defaultRate, days: s.defaultDays, name: 'Rest of India' };
}
