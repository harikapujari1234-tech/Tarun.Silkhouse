import express, { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.ts';
import { ah, badRequest, conflict, notFound, parse } from '../lib/errors.ts';
import { log } from '../lib/log.ts';
import { bump } from '../lib/cache.ts';
import { layout, sendMail, whatsappOrderText } from '../lib/mail.ts';
import { buildReturnStatus, exchangeKey, getExchangeClaim, getReturnsPolicy, RETURN_REASONS } from '../lib/returns.ts';
import { env } from '../env.ts';
import { rewardsFor } from '../lib/offers.ts';
import { createOrder, markPaid } from '../lib/orders.ts';
import { buildQuote, quoteInputSchema } from '../lib/pricing.ts';
import { razorpay, razorpayEnabled, razorpayKeyId, verifyPaymentSignature, verifyWebhookSignature } from '../lib/razorpay.ts';

export const checkout = Router();

checkout.post(
  '/checkout/quote',
  ah(async (req, res) => {
    const input = parse(quoteInputSchema, req.body);
    const quote = await buildQuote(input, { userId: req.user?.id });
    res.json({ quote, razorpay: razorpayEnabled() });
  }),
);

const phone = z
  .string()
  .transform((s) => s.replace(/[^\d]/g, '').replace(/^91(?=\d{10}$)/, ''))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'));

export const shipSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone,
  line1: z.string().trim().min(3).max(160),
  line2: z.string().trim().max(160).optional(),
  landmark: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit pincode'),
  lat: z.number().min(6).max(38).optional(), // India bounding box
  lng: z.number().min(68).max(98).optional(),
});

const placeSchema = quoteInputSchema.extend({
  expectedTotal:z.number().int(), expectedNow:z.number().int(),
  idempotencyKey: z.string().min(16).max(64),
  email: z.string().trim().toLowerCase().email(),
  ship: shipSchema,
  paymentMethod: z.enum(['RAZORPAY', 'COD']),
  giftMessage: z.string().trim().max(300).optional(),
  saveAddress: z.boolean().optional(),
});

checkout.post(
  '/checkout/place',
  ah(async (req, res) => {
    const input = parse(placeSchema, req.body);
    const quote = await buildQuote({ ...input, pincode: input.ship.pincode }, { userId: req.user?.id, strict: true });

    if(!razorpayEnabled()) throw badRequest('Online payments are temporarily unavailable.');
    if(input.expectedTotal!==quote.total || input.expectedNow!==quote.dueNow) throw conflict('Total changed. Refresh checkout and review the new amount.');
    const { order, reused } = await createOrder({
      idempotencyKey: input.idempotencyKey,
      quote,
      userId: req.user?.id ?? null,
      email: input.email,
      ship: input.ship,
      method: input.paymentMethod,
      giftMessage: input.giftMessage,
    });

    if (!reused && req.user && input.saveAddress) {
      const exists = await prisma.address.findFirst({ where: { userId: req.user.id, line1: input.ship.line1, pincode: input.ship.pincode } });
      if (!exists) {
        const count = await prisma.address.count({ where: { userId: req.user.id } });
        await prisma.address.create({ data: { ...input.ship, userId: req.user.id, isDefault: count === 0 } });
      }
    }

    const pay = order.payments.find(p=>p.method==='RAZORPAY');
    if (!pay || order.status!=='PENDING_PAYMENT' || order.paymentMethod!==input.paymentMethod || pay.amount!==quote.dueNow || order.total!==quote.total)
      throw conflict('Order details have changed. Please check your orders before retrying.');
    let rzpOrderId = pay?.razorpayOrderId ?? null;
    if (!rzpOrderId) {
      const rzp = await razorpay().orders.create({
        amount: pay.amount,
        currency: 'INR',
        receipt: order.number,
        notes: { orderId: order.id },
      });
      rzpOrderId = rzp.id;
      const saved=await prisma.payment.updateMany({where:{id:pay.id,razorpayOrderId:null},data:{razorpayOrderId:rzpOrderId}});
      if(!saved.count) rzpOrderId=(await prisma.payment.findUniqueOrThrow({where:{id:pay.id}})).razorpayOrderId;
    }
    res.json({
      order: { number: order.number, status: order.status, total: order.total },
      razorpay: { keyId: razorpayKeyId(), orderId: rzpOrderId, amount: pay.amount, currency: 'INR' },
    });
  }),
);

checkout.post(
  '/checkout/verify',
  ah(async (req, res) => {
    const b = parse(
      z.object({ razorpay_order_id: z.string(), razorpay_payment_id: z.string(), razorpay_signature: z.string() }),
      req.body,
    );
    if (!verifyPaymentSignature(b.razorpay_order_id, b.razorpay_payment_id, b.razorpay_signature)) {
      throw badRequest('Payment could not be verified. Contact the store before retrying.', 'bad_signature');
    }
    let payment = await razorpay().payments.fetch(b.razorpay_payment_id);
    if (payment.status === 'authorized' && payment.order_id === b.razorpay_order_id && payment.currency === 'INR') {
      const expected = await prisma.payment.findUnique({ where: { razorpayOrderId: b.razorpay_order_id } });
      if (expected && Number(payment.amount) === expected.amount) {
        try {
          payment = await razorpay().payments.capture(b.razorpay_payment_id, expected.amount, 'INR');
        } catch {
          payment = await razorpay().payments.fetch(b.razorpay_payment_id);
        }
      }
    }
    await checkCapture(b.razorpay_order_id, payment);
    const order = await markPaid(b.razorpay_order_id, b.razorpay_payment_id, { source: 'checkout' });
    res.json({ order: { number: order.number, status: order.status } });
  }),
);

/** Razorpay webhook — mount BEFORE express.json() so we can verify the raw body. */
export const razorpayWebhook = Router();
razorpayWebhook.post(
  '/razorpay',
  express.raw({ type: 'application/json', limit: '1mb' }),
  ah(async (req, res) => {
    const sig = req.header('x-razorpay-signature') ?? '';
    if (!verifyWebhookSignature(req.body as Buffer, sig)) {
      log.warn('razorpay_webhook_bad_signature');
      return res.status(400).json({ ok: false });
    }
    const event = JSON.parse((req.body as Buffer).toString('utf8')) as {
      event: string;
      payload: { payment?: { entity: { id: string; order_id: string; status: string; amount:number; currency:string } }; refund?: { entity: { payment_id: string; amount: number } } };
    };
    if (event.event === 'payment.captured' || event.event === 'order.paid') {
      const p = event.payload.payment?.entity;
      if(p?.order_id){
        await checkCapture(p.order_id,p);
        await markPaid(p.order_id,p.id,{source:'webhook',event:event.event});
      }
    } else if (event.event === 'payment.failed') {
      const p = event.payload.payment?.entity;
      if (p?.order_id) await prisma.payment.updateMany({ where: { razorpayOrderId: p.order_id, status: 'CREATED' }, data: { status: 'FAILED' } });
    }
    res.json({ ok: true });
  }),
);

/** Public order view for the confirmation page and "track my order" (needs number + phone). */
checkout.get(
  '/orders/track',
  ah(async (req, res) => {
    const q = parse(z.object({ number: z.string().trim().toUpperCase().min(4).max(30), phone }), req.query);
    const o = await prisma.order.findFirst({
      where: { number: q.number, phone: q.phone },
      include: { payments:true, items: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    if (!o) throw notFound('We could not find an order with that number and phone');
    const [policy, claim, rewards] = await Promise.all([getReturnsPolicy(), getExchangeClaim(o.id), rewardsFor([o])]);
    res.json({ order: { ...publicOrder(o), reward: rewards.get(o.id), returnStatus: buildReturnStatus(o, policy, claim) } });
  }),
);

export function publicOrder(o: {
  number: string;
  status: string;
  payments?:{method:string;status:string;amount:number}[];
  paymentMethod: string;
  total: number;
  subtotal: number;
  discount: number;
  shipping: number;
  codFee: number;
  giftWrap: number;
  createdAt: Date;
  shipName: string;
  shipCity: string;
  shipPincode: string;
  courier: string | null;
  awb: string | null;
  trackingUrl: string | null;
  email: string;
  items: { productId: string | null; name: string; colourName: string; qty: number; unitPrice: number; servicesFee: number; image: string | null }[];
  events: { status: string; note: string | null; createdAt: Date }[];
}) {
  return {
    number: o.number,
    status: o.status,
    paymentMethod: o.paymentMethod,
    advance:o.paymentMethod==='COD'?o.payments?.find(p=>p.method==='RAZORPAY' && p.status==='PAID')?.amount:undefined,
    balance:o.payments?.find(p=>p.method==='COD' && p.status==='COD_PENDING')?.amount,
    total: o.total,
    subtotal: o.subtotal,
    discount: o.discount,
    shipping: o.shipping,
    codFee: o.codFee,
    giftWrap: o.giftWrap,
    createdAt: o.createdAt,
    shipName: o.shipName,
    shipCity: o.shipCity,
    shipPincode: o.shipPincode,
    courier: o.courier,
    awb: o.awb,
    trackingUrl: o.trackingUrl,
    items: o.items.map((i) => ({ productId: i.productId, name: i.name, colourName: i.colourName, qty: i.qty, unitPrice: i.unitPrice, servicesFee: i.servicesFee, image: i.image })),
    events: o.events.map((e) => ({ status: e.status, note: e.note, at: e.createdAt })),
    whatsappText: whatsappOrderText(o),
  };
}

/** Lets the confirmation page fetch the order right after payment without asking for the phone again. */
checkout.post(
  '/orders/confirmation',
  ah(async (req, res) => {
    const b = parse(z.object({ number: z.string().max(30), idempotencyKey: z.string().min(16).max(64) }), req.body);
    const o = await prisma.order.findFirst({
      where: { number: b.number, idempotencyKey: b.idempotencyKey },
      include: { payments:true, items: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    if (!o) throw notFound('Order not found');
    const [policy, claim, rewards] = await Promise.all([getReturnsPolicy(), getExchangeClaim(o.id), rewardsFor([o])]);
    res.json({ order: { ...publicOrder(o), reward: rewards.get(o.id), returnStatus: buildReturnStatus(o, policy, claim) } });
  }),
);

/** Saves the bag server-side (for signed-in users or guests who typed an email) — used for abandoned-bag reminders. */
checkout.post(
  '/cart/sync',
  ah(async (req, res) => {
    const b = parse(
      z.object({
        cartId: z.string().max(40).optional(),
        email: z.string().email().optional(),
        items: z.array(z.object({ productId: z.string(), colourId: z.string(), qty: z.number().int().min(1).max(10) })).max(30),
      }),
      req.body,
    );
    const valid = await prisma.productColour.findMany({ where: { id: { in: b.items.map((i) => i.colourId) } }, select: { id: true, productId: true } });
    const ok = new Set(valid.map((v) => `${v.productId}:${v.id}`));
    const items = b.items.filter((i) => ok.has(`${i.productId}:${i.colourId}`));
    let cart = b.cartId ? await prisma.cart.findUnique({ where: { id: b.cartId } }) : null;
    if (cart && cart.userId && cart.userId !== req.user?.id) cart = null;
    if (!cart) cart = await prisma.cart.create({ data: { userId: req.user?.id ?? null, email: b.email ?? req.user?.email ?? null } });
    await prisma.$transaction([
      prisma.cartItem.deleteMany({ where: { cartId: cart.id } }),
      prisma.cartItem.createMany({ data: items.map((i) => ({ ...i, cartId: cart!.id })) }),
      prisma.cart.update({ where: { id: cart.id }, data: { email: b.email ?? cart.email, userId: req.user?.id ?? cart.userId, remindedAt: null } }),
    ]);
    res.json({ cartId: cart.id });
  }),
);

checkout.post(
  '/orders/return-request',
  ah(async (req, res) => {
    const b = parse(
      z.object({
        number: z.string().trim().toUpperCase().min(4).max(30),
        phone: phone.optional(),
        reason: z.enum(RETURN_REASONS),
        description: z.string().trim().min(5, 'Please briefly describe the issue').max(1500),
        video: z.union([z.literal(''), z.string().trim().url().startsWith('https://').max(1200)]).default(''),
        agreed: z.literal(true),
      }),
      req.body,
    );
    const where = req.user
      ? {
          number: b.number,
          OR: [
            { userId: req.user.id },
            ...(req.user.email ? [{ email: req.user.email }] : []),
            ...(b.phone ? [{ phone: b.phone }] : []),
          ],
        }
      : b.phone
        ? { number: b.number, phone: b.phone }
        : null;
    if (!where) throw badRequest('Enter the mobile number used for this order.');
    const o = await prisma.order.findFirst({ where, include: { events: { orderBy: { createdAt: 'asc' } } } });
    if (!o) throw notFound('Order not found');
    const [policy, existing] = await Promise.all([getReturnsPolicy(), getExchangeClaim(o.id)]);
    if (existing) throw conflict('A return/exchange request has already been submitted for this order.');
    const check = buildReturnStatus(o, policy, existing);
    if (!check.eligible) throw badRequest(check.reason ?? 'This order is not eligible for a return request.');
    if (policy.requireVideo && !b.video) {
      throw badRequest('Please paste an https:// parcel-opening (unboxing) video link (e.g. Google Drive or YouTube unlisted).');
    }
    const now = new Date().toISOString();
    const claim = {
      stage: 'Requested' as const,
      notes: '',
      reply: '',
      video: b.video,
      reason: b.reason,
      description: b.description,
      requestedBy: 'customer' as const,
      requestedAt: now,
      updatedAt: now,
    };
    await prisma.$transaction([
      prisma.setting.upsert({
        where: { key: exchangeKey(o.id) },
        create: { key: exchangeKey(o.id), value: claim },
        update: { value: claim },
      }),
      prisma.orderStatusEvent.create({
        data: { orderId: o.id, status: o.status, note: `Return/exchange requested: ${b.reason}` },
      }),
    ]);
    bump();
    if (env.ORDER_ALERT_EMAIL) {
      void layout(
        `Return requested · ${o.number}`,
        `<p>Customer <strong>${o.shipName}</strong> (${o.phone}) requested a return/exchange.</p>
         <p><strong>Reason:</strong> ${b.reason}</p>
         <p><strong>Details:</strong> ${b.description.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)}</p>
         ${b.video ? `<p><a href="${b.video}">View unboxing video</a></p>` : ''}
         <p><a href="${env.PUBLIC_URL}/admin/returns">Open Admin Returns</a></p>`,
      ).then((html) => sendMail(env.ORDER_ALERT_EMAIL!, `Return requested — ${o.number}`, html));
    }
    res.json({ returnStatus: buildReturnStatus(o, policy, claim) });
  }),
);

checkout.post(
  '/orders/:number/cancel-pending',
  ah(async (req, res) => {
    // Customer closed the Razorpay window: keep the hold (they may retry); nothing to do server-side.
    const o = await prisma.order.findUnique({ where: { number: req.params.number } });
    if (!o) throw notFound();
    if (o.status !== 'PENDING_PAYMENT') throw conflict('Order is not awaiting payment');
    res.json({ ok: true });
  }),
);

async function checkCapture(orderId:string,p:{order_id?:string|null;status:string;currency:string;amount:number|string}){
  const expected=await prisma.payment.findUnique({where:{razorpayOrderId:orderId}});
  if(!expected || p.order_id!==orderId || p.status!=='captured' || p.currency!=='INR' || Number(p.amount)!==expected.amount)
    throw conflict('Payment confirmation pending. Check your order before paying again.');
}
