import { isRewardCode, issueReward, promiseReward, rewardsFor, withdrawReward } from './offers.ts';
import crypto from 'node:crypto';
import { Prisma, prisma } from '../db.ts';
import type { OrderStatus, PaymentMethod } from '../generated/prisma/enums.ts';
import { conflict, notFound } from './errors.ts';
import { log } from './log.ts';
import { sendOrderConfirmation } from './mail.ts';
import type { Quote } from './pricing.ts';

type Tx = Prisma.TransactionClient;

export type ShipTo = {
  name: string;
  phone: string;
  line1: string;
  line2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  lat?: number;
  lng?: number;
};

function orderNumber() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `TS${ymd}-${crypto.randomInt(1000, 9999)}${crypto.randomInt(0, 9)}`;
}

/**
 * Creates the order and reserves stock in ONE transaction.
 * Stock decrement uses `UPDATE … WHERE stock >= qty`, so two shoppers racing for the last piece
 * cannot both succeed: the second update matches 0 rows and the whole transaction rolls back.
 */
export async function createOrder(args: {
  idempotencyKey: string;
  quote: Quote;
  userId: string | null;
  email: string;
  ship: ShipTo;
  method: PaymentMethod;
  couponCode?: string | null;
  giftMessage?: string | null;
}) {
  const existing = await prisma.order.findUnique({ where: { idempotencyKey: args.idempotencyKey }, include: { payments: true } });
  if (existing) return { order: existing, reused: true };

  const { quote } = args;
  const wanted = new Map<string, number>();
  for (const l of quote.lines) wanted.set(l.colourId, (wanted.get(l.colourId) ?? 0) + l.qty);

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const order = await prisma.$transaction(
        async (tx: Tx) => {
          for (const [colourId, qty] of wanted) {
            const r = await tx.productColour.updateMany({ where: { id: colourId, stock: { gte: qty } }, data: { stock: { decrement: qty } } });
            if (r.count !== 1) {
              const line = quote.lines.find((l) => l.colourId === colourId);
              throw conflict(`Sorry — ${line?.name ?? 'an item'} (${line?.colourName ?? ''}) just sold out.`, 'sold_out', { colourId });
            }
          }
          const status: OrderStatus = 'PENDING_PAYMENT';
          const o = await tx.order.create({
            data: {
              number: orderNumber(),
              idempotencyKey: args.idempotencyKey,
              userId: args.userId,
              email: args.email,
              phone: args.ship.phone,
              status,
              paymentMethod: args.method,
              subtotal: quote.subtotal,
              discount: quote.discount,
              shipping: quote.shipping,
              codFee: quote.codFee,
              giftWrap: quote.giftWrap,
              total: quote.total,
              couponCode: quote.coupon?.code ?? null,
              giftMessage: args.giftMessage ?? null,
              shipName: args.ship.name,
              shipLine1: args.ship.line1,
              shipLine2: args.ship.line2 ?? null,
              shipLandmark: args.ship.landmark ?? null,
              shipCity: args.ship.city,
              shipState: args.ship.state,
              shipPincode: args.ship.pincode,
              lat: args.ship.lat ?? null,
              lng: args.ship.lng ?? null,
              items: {
                create: quote.lines.map((l) => ({
                  productId: l.productId,
                  colourId: l.colourId,
                  name: l.name,
                  colourName: l.colourName,
                  image: l.image,
                  unitPrice: l.unitPrice,
                  qty: l.qty,
                  servicesFee: l.servicesFee,
                  options: (l.options ?? undefined) as Prisma.InputJsonValue | undefined,
                })),
              },
              events: { create: { status, note: (args.method === 'COD' ? 'Awaiting COD advance' : 'Awaiting payment') + (quote.discountLabel ? ` · ${quote.discountLabel}` : '') } },
              payments: { create: [
                {method:'RAZORPAY',status:'CREATED',amount:quote.dueNow},
                ...(quote.dueLater ? [{method:'COD' as const,status:'COD_PENDING' as const,amount:quote.dueLater}] : [])
              ] },
            },
            include: { payments: true, items: true },
          });
          if (quote.reward) await promiseReward(tx, o.id, quote.reward);
          return o;
        },
        { isolationLevel: 'ReadCommitted', timeout: 15_000 },
      );
      return { order, reused: false };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const target = String(e.meta?.target ?? '');
        if (target.includes('idempotency')) {
          const o = await prisma.order.findUnique({ where: { idempotencyKey: args.idempotencyKey }, include: { payments: true } });
          if (o) return { order: o, reused: true };
        }
        continue; // order number collision — retry with a new number
      }
      throw e;
    }
  }
  throw new Error('Could not allocate an order number');
}

/**
 * Payment, expiry and admin status changes can hit the same order at the same moment.
 * Each one locks the order row first, then reads it, so it always decides on the current status.
 * Use with READ COMMITTED: under MySQL's default isolation the later read could return an old snapshot.
 */
async function lockOrder(tx: Tx, orderId: string) {
  await tx.$queryRaw`SELECT id FROM \`Order\` WHERE id = ${orderId} FOR UPDATE`;
  return tx.order.findUnique({ where: { id: orderId } });
}
const LOCKED_TX = { isolationLevel: 'ReadCommitted', timeout: 15_000 } as const;

/** Takes stock again for an order whose hold was released. All items or none: returns false if any is short. */
async function reserveAgain(tx: Tx, orderId: string) {
  const items = await tx.orderItem.findMany({ where: { orderId } });
  const taken: { colourId: string; qty: number }[] = [];
  for (const { colourId, qty } of items) {
    if (!colourId) continue;
    const r = await tx.productColour.updateMany({ where: { id: colourId, stock: { gte: qty } }, data: { stock: { decrement: qty } } });
    if (r.count === 1) {
      taken.push({ colourId, qty });
      continue;
    }
    for (const t of taken) await tx.productColour.updateMany({ where: { id: t.colourId }, data: { stock: { increment: t.qty } } });
    return false;
  }
  return true;
}

/** Marks a Razorpay order paid (idempotent — safe for both the browser callback and the webhook). */
export async function markPaid(razorpayOrderId: string, razorpayPaymentId: string, raw: unknown) {
  const result = await prisma.$transaction(async (tx: Tx) => {
    const pay = await tx.payment.findUnique({ where: { razorpayOrderId } });
    if (!pay) throw notFound('Payment not found');
    let order = await lockOrder(tx, pay.orderId);
    if (!order) throw notFound('Order not found');
    const claimed=await tx.payment.updateMany({
      where: { id: pay.id, status:{in:['CREATED','FAILED']} },
      data: { status: 'PAID', razorpayPaymentId, raw: raw as Prisma.InputJsonValue },
    });
    if(!claimed.count) return {order,changed:false};
    if (order.status === 'PENDING_PAYMENT' || order.status === 'CANCELLED') {
      // Payment arrived after the hold expired: try to re-reserve; if impossible, admin must refund.
      // stockReleased then stays true, so cancelling later cannot add back stock this order never took.
      const reserved = !order.stockReleased || (await reserveAgain(tx, order.id));
      order = await tx.order.update({
        where: { id: order.id },
        data: {
          status: 'PLACED',
          stockReleased: !reserved,
          ...(reserved ? {} : { notes: 'PAID AFTER HOLD EXPIRED — stock unavailable, please refund or source the saree.' }),
          events: { create: { status: 'PLACED', note: order.paymentMethod==='COD'?'COD advance received (Razorpay)':'Payment received (Razorpay)' } },
        },
      });
      if (order.couponCode) {
        await tx.coupon.updateMany({ where: { code: order.couponCode }, data: { usedCount: { increment: 1 } } });
        // Two checkouts opened with the same one-time code can both be paid. Keep the order, but tell the store.
        const c = isRewardCode(order.couponCode) ? await tx.coupon.findUnique({ where: { code: order.couponCode } }) : null;
        if (c?.usageLimit && c.usedCount > c.usageLimit)
          order = await tx.order.update({
            where: { id: order.id },
            data: { notes: [order.notes, `REWARD CODE USED TWICE: ${c.code} was already used on another order.`].filter(Boolean).join('\n') },
          });
      }
    }
    return { order, changed: true };
  }, LOCKED_TX);
  if (result.changed) void notifyPlaced(result.order.id);
  return result.order;
}

export async function notifyPlaced(orderId: string) {
  try {
    const o = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true, payments:true } });
    if (o) await sendOrderConfirmation(o, (await rewardsFor([o])).get(o.id));
  } catch (e) {
    log.error('notify_failed', { orderId, err: String(e) });
  }
}

/** Puts reserved stock back (cancel, return, or unpaid hold expiry). Runs at most once per order. */
export async function releaseStock(tx: Tx, orderId: string) {
  const o = await tx.order.findUnique({ where: { id: orderId }, include: { items: true, payments:true } });
  if (!o || o.stockReleased) return;
  for (const it of o.items) {
    if (it.colourId) await tx.productColour.updateMany({ where: { id: it.colourId }, data: { stock: { increment: it.qty } } });
  }
  await tx.order.update({ where: { id: orderId }, data: { stockReleased: true } });
}

const FLOW: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ['CANCELLED'],
  PLACED: ['PACKED', 'SHIPPED', 'CANCELLED'],
  PACKED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED', 'RETURNED'],
  DELIVERED: ['RETURNED'],
  CANCELLED: [],
  RETURNED: [],
};

export async function changeStatus(orderId: string, to: OrderStatus, note?: string) {
  return prisma.$transaction(async (tx: Tx) => {
    const o = await lockOrder(tx, orderId);
    if (!o) throw notFound('Order not found');
    if (o.status === to) return o;
    if (!FLOW[o.status].includes(to)) throw conflict(`Cannot move an order from ${o.status} to ${to}`);
    if (to === 'CANCELLED' || to === 'RETURNED') {
      await releaseStock(tx, orderId);
      await withdrawReward(tx, orderId);
      // The customer gets their reward code back. Unpaid orders never used it up.
      if (o.status !== 'PENDING_PAYMENT' && isRewardCode(o.couponCode))
        await tx.coupon.updateMany({ where: { code: o.couponCode!, usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } });
    }
    if (to === 'DELIVERED') await issueReward(tx, orderId);
    if (to === 'DELIVERED' && o.paymentMethod === 'COD') {
      await tx.payment.updateMany({ where: { orderId, method: 'COD' }, data: { status: 'COD_COLLECTED' } });
    }
    return tx.order.update({ where: { id: orderId }, data: { status: to, events: { create: { status: to, note } } } });
  }, LOCKED_TX);
}

/** Unpaid Razorpay orders hold stock for 30 minutes, then release it. */
export async function expireUnpaid() {
  const cutoff = new Date(Date.now() - 30 * 60 * 1000);
  const stale = await prisma.order.findMany({
    where: { status: 'PENDING_PAYMENT', createdAt: { lt: cutoff }, stockReleased: false },
    select: { id: true },
    take: 50,
  });
  let count = 0;
  for (const s of stale) {
    const expired = await prisma.$transaction(async (tx: Tx) => {
      // The customer may have paid since the list above was read: leave that order alone.
      const o = await lockOrder(tx, s.id);
      if (o?.status !== 'PENDING_PAYMENT') return false;
      await releaseStock(tx, s.id);
      await tx.order.update({
        where: { id: s.id },
        data: { status: 'CANCELLED', events: { create: { status: 'CANCELLED', note: 'Payment not completed within 30 minutes' } } },
      });
      return true;
    }, LOCKED_TX);
    if (expired) count++;
  }
  if (count) log.info('expired_unpaid_orders', { count });
}
