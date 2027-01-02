import { paymentPlan } from './payment-plan.ts';
import { z } from 'zod';
import { prisma } from '../db.ts';
import { badRequest } from './errors.ts';
import { bulkFor, getOffers, rewardFor, type Reward } from './offers.ts';
import { getSettings, zoneFor } from './settings.ts';

export const stitchingSchema = z.object({
  bust: z.number().min(20).max(60),
  waist: z.number().min(18).max(60),
  shoulder: z.number().min(10).max(24),
  sleeveLength: z.number().min(0).max(25),
  blouseLength: z.number().min(10).max(24),
  neckFront: z.number().min(3).max(12).optional(),
  neckBack: z.number().min(3).max(14).optional(),
  notes: z.string().max(400).optional(),
});

export const lineSchema = z.object({
  productId: z.string().min(1),
  colourId: z.string().min(1),
  qty: z.number().int().min(1).max(10),
  options: z
    .object({
      fallPico: z.boolean().optional(),
      stitching: stitchingSchema.optional(),
    })
    .optional(),
});
export type Line = z.infer<typeof lineSchema>;

export const quoteInputSchema = z.object({
  items: z.array(lineSchema).min(1).max(30),
  couponCode: z.string().trim().max(40).optional(),
  pincode: z
    .string()
    .regex(/^[1-9]\d{5}$/)
    .optional(),
  paymentMethod: z.enum(['RAZORPAY', 'COD']).optional(),
  giftWrap: z.boolean().optional(),
});
export type QuoteInput = z.infer<typeof quoteInputSchema>;

export type QuoteLine = {
  productId: string;
  colourId: string;
  slug: string;
  name: string;
  colourName: string;
  image: string | null;
  unitPrice: number;
  mrp: number;
  qty: number;
  servicesFee: number;
  lineTotal: number;
  stock: number;
  options: Line['options'];
};

export type Quote = {
  lines: QuoteLine[];
  subtotal: number;
  discount: number;
  shipping: number;
  codFee: number;
  giftWrap: number;
  total: number;
  advance: number;
  dueNow: number;
  dueLater: number;
  coupon: { code: string; message: string } | null;
  couponError: string | null;
  /** Set when a valid code was not used because another offer takes more off. */
  couponNote: string | null;
  discountLabel: string | null;
  /** How many more sarees reach the next "buy more, save more" amount. */
  bulkNext: { add: number; amount: number } | null;
  reward: Reward | null;
  cod: { available: boolean; reason?: string };
  delivery: { days: number; zone: string } | null;
  freeShippingAbove: number;
  problems: { productId: string; colourId: string; message: string }[];
};

/**
 * The single source of truth for money. Everything the browser shows is recomputed here
 * from the database — the client never sends prices.
 */
export async function buildQuote(
  input: QuoteInput,
  opts: { userId?: string | null; strict?: boolean } = {},
): Promise<Quote> {
  const settings = await getSettings();
  if (settings.store.maintenance && opts.strict) throw badRequest('Checkout is paused during maintenance.');
  const colourIds = [...new Set(input.items.map((i) => i.colourId))];
  const colours = await prisma.productColour.findMany({
    where: { id: { in: colourIds } },
    include: {
      product: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } } },
      images: { orderBy: { sortOrder: 'asc' }, take: 1 },
    },
  });
  const byId = new Map(colours.map((c) => [c.id, c]));

  const problems: Quote['problems'] = [];
  const lines: QuoteLine[] = [];
  // Merge duplicate lines of the same colour+options so stock checks are correct.
  const qtyByColour = new Map<string, number>();

  for (const item of input.items) {
    const c = byId.get(item.colourId);
    if (!c || c.productId !== item.productId || !c.product.isActive) {
      problems.push({
        productId: item.productId,
        colourId: item.colourId,
        message: 'This saree is no longer available',
      });
      continue;
    }
    const p = c.product;
    const unitPrice = p.price + c.priceDelta;
    let servicesFee = 0;
    if (item.options?.fallPico) {
      if (!p.falloPicoPrice) throw badRequest(`Fall & pico is not offered for ${p.name}`);
      servicesFee += p.falloPicoPrice;
    }
    if (item.options?.stitching) {
      if (!p.stitchingPrice) throw badRequest(`Blouse stitching is not offered for ${p.name}`);
      servicesFee += p.stitchingPrice;
    }
    const wanted = (qtyByColour.get(c.id) ?? 0) + item.qty;
    qtyByColour.set(c.id, wanted);
    if (c.stock <= 0)
      problems.push({ productId: p.id, colourId: c.id, message: `${p.name} (${c.colourName}) is sold out` });
    else if (wanted > c.stock)
      problems.push({
        productId: p.id,
        colourId: c.id,
        message: `Only ${c.stock} left of ${p.name} (${c.colourName})`,
      });

    lines.push({
      productId: p.id,
      colourId: c.id,
      slug: p.slug,
      name: p.name,
      colourName: c.colourName,
      image: c.images[0]?.url ?? p.images[0]?.url ?? null,
      unitPrice,
      mrp: p.mrp + c.priceDelta,
      qty: item.qty,
      servicesFee,
      lineTotal: (unitPrice + servicesFee) * item.qty,
      stock: c.stock,
      options: item.options,
    });
  }

  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);

  // Coupon
  let discount = 0;

  let coupon: Quote['coupon'] = null;
  let couponError: string | null = null;
  let couponNote: string | null = null;
  let discountLabel: string | null = null;
  if (input.couponCode) {
    const code = input.couponCode.toUpperCase();
    const cp = await prisma.coupon.findUnique({ where: { code } });
    if (!cp || !cp.isActive) couponError = 'This code is not valid';
    else if (cp.expiresAt && cp.expiresAt < new Date()) couponError = 'This code has expired';
    else if (cp.usageLimit !== null && cp.usedCount >= cp.usageLimit) couponError = 'This code has been fully used';
    else if (subtotal < cp.minCart)
      couponError = `Add ₹${Math.ceil((cp.minCart - subtotal) / 100).toLocaleString('en-IN')} more to use this code`;
    else {
      if (cp.perUser && opts.userId) {
        const used = await prisma.order.count({
          where: { userId: opts.userId, couponCode: code, status: { notIn: ['CANCELLED', 'PENDING_PAYMENT'] } },
        });
        if (used >= cp.perUser) couponError = 'You have already used this code';
      }
      if (!couponError) {
        if (cp.type === 'PERCENT') {
          discount = Math.floor((subtotal * cp.value) / 100);
          if (cp.maxDiscount) discount = Math.min(discount, cp.maxDiscount);
          coupon = { code, message: `${cp.value}% off applied` };
        } else if (cp.type === 'FLAT') {
          discount = Math.min(cp.value, subtotal);
          coupon = { code, message: `₹${(cp.value / 100).toLocaleString('en-IN')} off applied` };
        } else {
          coupon = { code, message: 'Free shipping applied' };
        }
      }
    }
  }

  const offer = settings.store.offer;
  const now = new Date().toISOString();
  if (!input.couponCode && offer?.enabled && now >= offer.start && now < offer.end) {
    const ids = offer.collection
      ? new Set(
          (
            await prisma.collectionProduct.findMany({
              where: { collectionId: offer.collection, productId: { in: lines.map((l) => l.productId) } },
            })
          ).map((c) => c.productId),
        )
      : null;
    const eligible = lines.filter((l) => !ids || ids.has(l.productId));
    if (
      eligible.reduce((n, l) => n + l.qty, 0) >= offer.minQty &&
      (!offer.firstOnly ||
        (opts.userId &&
          !(await prisma.order.count({
            where: { userId: opts.userId, status: { notIn: ['CANCELLED', 'RETURNED'] } },
          }))))
    ) {
      discount = Math.floor((eligible.reduce((n, l) => n + l.unitPrice * l.qty, 0) * offer.percent) / 100);
      discountLabel = offer.name;
    }
  }
  const shippingAt = (amount: number) =>
    settings.shipping.useZones && input.paymentMethod !== 'COD' && amount < settings.shipping.freeShippingAbove
      ? input.pincode
        ? zoneFor(input.pincode, settings.shipping).rate
        : settings.shipping.defaultRate
      : 0;
  // Only one discount per order: "buy more, save more" replaces a code or timed offer that takes less off.
  const offers = await getOffers();
  const pieces = lines.reduce((n, l) => n + l.qty, 0);
  const bulk = bulkFor(offers, pieces);
  const sarees = lines.reduce((n, l) => n + l.unitPrice * l.qty, 0);
  // Never more than the sarees cost, so an amount meant for real prices can't make an order free.
  const bulkOff = bulk.current && bulk.current.amount < sarees ? bulk.current.amount : 0;
  const freeShipping = coupon?.message === 'Free shipping applied';
  if (bulkOff > 0 && bulkOff >= (freeShipping ? shippingAt(subtotal) : discount)) {
    if (coupon) couponNote = `Buying ${pieces} sarees takes more off than ${coupon.code}, so we used that. Your code is not used up.`;
    coupon = null;
    discount = bulkOff;
    discountLabel = `${pieces} sarees offer`;
  }
  const afterDiscount = subtotal - discount;
  const shipping = coupon?.message === 'Free shipping applied' ? 0 : shippingAt(afterDiscount);
  const delivery = input.pincode
    ? { days: input.paymentMethod === 'COD' ? 8 : 3, zone: zoneFor(input.pincode, settings.shipping).name }
    : null;
  // COD rules
  let cod: Quote['cod'] = { available: settings.cod.enabled };
  if (!settings.cod.enabled) cod = { available: false, reason: 'Cash on delivery is not available right now' };
  else if (input.items.some((i) => settings.cod.excluded.includes(i.productId)))
    cod = { available: false, reason: 'One or more sarees require prepaid checkout.' };
  else if (afterDiscount + shipping > settings.cod.maxOrder)
    cod = {
      available: false,
      reason: `COD is available for orders up to ₹${(settings.cod.maxOrder / 100).toLocaleString('en-IN')}`,
    };
  else if (input.pincode && settings.cod.blockedPrefixes.some((p) => input.pincode!.startsWith(p)))
    cod = { available: false, reason: 'COD is not available for this pincode' };
  else if (lines.some((l) => l.options?.stitching))
    cod = { available: false, reason: 'Stitched blouses need prepaid payment' };

  const codFee = input.paymentMethod === 'COD' && cod.available ? settings.cod.fee : 0;
  const giftWrap = input.giftWrap ? settings.shipping.giftWrapPrice : 0;
  const total = afterDiscount + shipping + codFee + giftWrap;

  const merchandise = sarees - discount;
  if (merchandise <= 0) cod = { available: false, reason: 'Use prepaid checkout for this total.' };
  const plan = paymentPlan(
    total,
    input.paymentMethod === 'COD' && cod.available,
    merchandise,
    settings.cod.advancePercent,
  );
  if (opts.strict) {
    if (plan.dueNow < 100) throw badRequest('The online payment must be at least ₹1.');
    if (problems.length) throw badRequest(problems[0].message, 'stock', problems);
    if (input.couponCode && couponError) throw badRequest(couponError, 'coupon');
    if (input.paymentMethod === 'COD' && !cod.available) throw badRequest(cod.reason ?? 'COD not available', 'cod');
    if (!lines.length) throw badRequest('Your bag is empty');
  }

  return {
    lines,
    subtotal,
    discount,
    shipping,
    codFee,
    giftWrap,
    total,
    ...plan,
    coupon,
    couponError,
    couponNote,
    discountLabel,
    bulkNext: bulk.next,
    reward: rewardFor(offers, lines.map((l) => l.productId)),
    cod,
    delivery,
    freeShippingAbove: settings.shipping.useZones ? settings.shipping.freeShippingAbove : 0,
    problems,
  };
}
