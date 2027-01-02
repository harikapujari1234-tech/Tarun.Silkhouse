// "Next-order reward" and "Buy more, save more": settings, prices, codes, cancel, return and emails.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import nodemailer from 'nodemailer';
import { memoryDb } from './memory-db.mjs';
Object.assign(process.env, {
  DATABASE_URL: 'mysql://test:test@127.0.0.1:1/test', ORDER_ALERT_EMAIL: '',
  RAZORPAY_KEY_ID: 'check-key', RAZORPAY_KEY_SECRET: 'check-secret',
  SMTP_HOST: '127.0.0.1', SMTP_USER: 'check', SMTP_PASS: 'check',
});
const mails = [];
nodemailer.createTransport = () => ({ sendMail: async (m) => mails.push(m) });

const { prisma: db } = await import('./src/db.ts');
const { checkout } = await import('./src/routes/checkout.ts');
const { catalog } = await import('./src/routes/catalog.ts');
const { adminStore } = await import('./src/routes/admin/store.ts');
const { adminOrders } = await import('./src/routes/admin/orders.ts');
const { razorpay } = await import('./src/lib/razorpay.ts');
const { errorHandler } = await import('./src/lib/errors.ts');

const saree = (id, price, extra = {}) => ({
  id: 'c-' + id, productId: id, colourName: 'Red', priceDelta: 0, stock: 50, images: [],
  product: { id, slug: id, name: 'Saree ' + id, price, mrp: price, isActive: true, images: [], falloPicoPrice: 0, stitchingPrice: 0, ...extra },
});
const t = memoryDb(db, [saree('a', 400000), saree('b', 300000), saree('c', 500000), saree('tiny', 100), saree('fall', 200000, { falloPicoPrice: 10000 })]);

// ---- Razorpay, without the network
const charged = new Map();
razorpay().orders.create = async ({ amount }) => {
  const id = 'rzp' + (charged.size + 1);
  charged.set(id, amount);
  return { id };
};
razorpay().payments.fetch = async (pid) => ({ id: pid, order_id: pid.slice(4), status: 'captured', amount: charged.get(pid.slice(4)), currency: 'INR' });

const app = express();
app.use(express.json(), checkout, catalog);
app.use('/admin', adminStore, adminOrders);
app.use(errorHandler);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const call = async (method, path, body) => {
  const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const ok = async (...args) => {
  const r = await call(...args);
  assert.equal(r.status, 200, args.slice(0, 2).join(' ') + ' ' + JSON.stringify(r.body));
  return r.body;
};
const bag = (...ids) => ids.map((id) => ({ productId: id, colourId: 'c-' + id, qty: 1 }));
const quote = async (items, extra = {}) => (await ok('POST', '/checkout/quote', { items, paymentMethod: 'RAZORPAY', ...extra })).quote;
const ship = { name: 'Test Buyer', phone: '9000000000', line1: '1 Test Street', city: 'Hyderabad', state: 'Telangana', pincode: '500001' };
let orders = 0;
const place = async (items, extra = {}) => {
  const q = await quote(items, { pincode: ship.pincode, ...extra });
  const r = await ok('POST', '/checkout/place', { items, paymentMethod: 'RAZORPAY', ...extra, ship, email: 'buyer@example.org',
    idempotencyKey: 'check-offers-' + String(++orders).padStart(6, '0'), expectedTotal: q.total, expectedNow: q.dueNow });
  assert.equal(charged.get(r.razorpay.orderId), q.dueNow, 'Razorpay is asked for exactly what the bag showed');
  return { ...r.order, rzp: r.razorpay.orderId, q, row: () => t.order.find((o) => o.number === r.order.number) };
};
const pay = (o) => ok('POST', '/checkout/verify', { razorpay_order_id: o.rzp, razorpay_payment_id: 'pay_' + o.rzp,
  razorpay_signature: crypto.createHmac('sha256', 'check-secret').update(`${o.rzp}|pay_${o.rzp}`).digest('hex') });
const buy = async (...args) => {
  const o = await place(...args);
  await pay(o);
  return o;
};
const move = async (o, ...steps) => {
  for (const status of steps) await ok('POST', `/admin/orders/${o.row().id}/status`, { status });
};
const shown = async (o) => (await ok('GET', `/orders/track?number=${o.number}&phone=${ship.phone}`)).order.reward;
const mailTo = async (subject) => {
  for (let i = 0; i < 100; i++) {
    const m = mails.find((x) => x.subject.includes(subject));
    if (m) return m.html;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw Error('No email: ' + subject);
};
const offers = {
  reward: { enabled: true, items: [{ productId: 'a', amount: 50000 }, { productId: 'b', amount: 80000 }], minNext: 200000, days: 30 },
  bulk: { enabled: true, tiers: [{ qty: 4, amount: 100000 }, { qty: 3, amount: 50000 }] },
};
const off = { reward: { ...offers.reward, enabled: false }, bulk: { ...offers.bulk, enabled: false } };

try {
  // ---- Off until the store turns them on
  let q = await quote(bag('a', 'b', 'c'));
  assert.deepEqual([q.discount, q.total, q.bulkNext, q.reward, q.discountLabel], [0, 1200000, null, null, null]);
  assert.deepEqual((await ok('GET', '/bootstrap')).offers, { bulk: [], reward: null });
  await ok('PUT', '/admin/offers', off);
  q = await quote(bag('a', 'b', 'c'));
  assert.deepEqual([q.discount, q.bulkNext, q.reward], [0, null, null], 'amounts typed in but switched off change nothing');
  assert.deepEqual((await ok('GET', '/bootstrap')).offers, { bulk: [], reward: null });
  const plainOrder = await buy(bag('a'));
  assert.equal(await shown(plainOrder), undefined);

  // ---- Settings that make no sense are refused
  const refuse = async (change, text) => {
    const r = await call('PUT', '/admin/offers', { ...offers, ...change });
    assert.equal(r.status, 400);
    assert.match(r.body.error.message, text);
  };
  await refuse({ bulk: { enabled: true, tiers: [] } }, /at least one amount/);
  await refuse({ bulk: { enabled: true, tiers: [{ qty: 3, amount: 50000 }, { qty: 4, amount: 40000 }] } }, /must give more off/);
  await refuse({ bulk: { enabled: true, tiers: [{ qty: 3, amount: 50000 }, { qty: 3, amount: 60000 }] } }, /listed twice/);
  await refuse({ bulk: { enabled: true, tiers: [{ qty: 3, amount: 0 }] } }, /Check the amounts/);
  await refuse({ reward: { ...offers.reward, items: [] } }, /at least one saree/);
  assert.equal((await call('POST', '/admin/coupons', { code: 'next-50', type: 'FLAT', value: 50 })).status, 400);
  await ok('PUT', '/admin/offers', offers);
  assert.deepEqual((await ok('GET', '/bootstrap')).offers, {
    bulk: [{ qty: 3, amount: 50000 }, { qty: 4, amount: 100000 }],
    reward: { amounts: { a: 50000, b: 80000 }, minNext: 200000, days: 30 },
  });

  // ---- Buy more, save more
  q = await quote(bag('a', 'c'));
  assert.deepEqual([q.discount, q.bulkNext], [0, { add: 1, amount: 50000 }]);
  q = await quote(bag('a', 'b', 'c'));
  assert.deepEqual([q.subtotal, q.discount, q.total, q.discountLabel, q.bulkNext], [1200000, 50000, 1150000, '3 sarees offer', { add: 1, amount: 100000 }]);
  q = await quote([{ ...bag('a')[0], qty: 5 }]);
  assert.deepEqual([q.discount, q.bulkNext], [100000, null], 'five of one saree get the four-saree amount');
  q = await quote(bag('a', 'b', 'c'), { paymentMethod: 'COD', pincode: '500001' });
  assert.deepEqual([q.total, q.dueNow, q.dueLater], [1200000, 230000, 970000], 'COD: 20% of 11,500 now; the rest and the 500 fee on delivery');
  q = await quote([{ ...bag('tiny')[0], qty: 3 }]);
  assert.deepEqual([q.discount, q.total], [0, 300], 'an amount above the price of the sarees is not used');

  // ---- One discount per order: the bigger one
  await ok('POST', '/admin/coupons', { code: 'BIG', type: 'FLAT', value: 900 });
  await ok('POST', '/admin/coupons', { code: 'SMALL', type: 'FLAT', value: 100, usageLimit: 1 });
  q = await quote(bag('a', 'b', 'c'), { couponCode: 'big' });
  assert.deepEqual([q.discount, q.coupon.code, q.couponNote, q.discountLabel], [90000, 'BIG', null, null]);
  q = await quote(bag('a', 'b', 'c'), { couponCode: 'SMALL' });
  assert.deepEqual([q.discount, q.coupon, q.couponError], [50000, null, null]);
  assert.match(q.couponNote, /SMALL.*not used up/);
  const three = await buy(bag('a', 'b', 'c'), { couponCode: 'SMALL' });
  assert.deepEqual([three.row().discount, three.row().couponCode, t.coupon.find((c) => c.code === 'SMALL').usedCount], [50000, null, 0]);
  assert.match(await mailTo(three.number), /Discount<\/td><td[^>]*>−₹500/);

  // ---- Next-order reward
  q = await quote(bag('c'));
  assert.equal(q.reward, null);
  q = await quote(bag('a', 'b'));
  assert.deepEqual(q.reward, { amount: 80000, minNext: 200000, days: 30 }, 'one reward per order: the highest');
  const first = await place(bag('a'), { paymentMethod: 'COD' });
  assert.equal(await shown(first), undefined, 'nothing before payment');
  await pay(first);
  assert.deepEqual(await shown(first), { amount: 50000, minNext: 200000, days: 30, state: 'pending' });
  assert.match(await mailTo(`${first.number} confirmed`), /You earned ₹500 off your next order on an order of ₹2,000 or more/);

  // Changing or switching off the offer doesn't touch a promise already made.
  await ok('PUT', '/admin/offers', { ...off, reward: { ...off.reward, items: [{ productId: 'a', amount: 100 }] } });
  await move(first, 'PACKED', 'SHIPPED');
  assert.equal((await shown(first)).state, 'pending');
  await move(first, 'DELIVERED');
  const ready = await shown(first);
  assert.deepEqual([ready.state, ready.amount], ['ready', 50000]);
  assert.match(ready.code, /^NEXT-[A-Z2-9]{8}$/);
  const days = (Date.parse(ready.expiresAt) - Date.now()) / 86_400_000;
  assert.ok(days > 29.9 && days <= 30);
  assert.ok((await mailTo(`${first.number} delivered`)).includes(ready.code));
  assert.ok(!(await ok('GET', '/admin/coupons')).items.some((c) => c.code === ready.code), 'reward codes stay out of the store codes list');
  const listed = (await ok('GET', '/admin/offers')).rewards.find((r) => r.number === first.number);
  assert.deepEqual([listed.code, listed.state, listed.name], [ready.code, 'ready', 'Test Buyer']);

  // ---- Using the code
  const code = { couponCode: ready.code };
  assert.match((await quote(bag('tiny'), code)).couponError, /more to use this code/);
  q = await quote(bag('c'), { couponCode: ready.code.toLowerCase() });
  assert.deepEqual([q.discount, q.total, q.couponError], [50000, 450000, null]);
  const second = await buy(bag('c'), code);
  assert.equal(second.row().couponCode, ready.code);
  assert.equal((await shown(first)).state, 'used');
  assert.match((await quote(bag('c'), code)).couponError, /fully used/);
  // Cancelling the order that used it gives it back. Cancelling an unpaid one changes nothing.
  await move(second, 'CANCELLED');
  assert.equal((await shown(first)).state, 'ready');
  const unpaid = await place(bag('c'), code);
  await move(unpaid, 'CANCELLED');
  assert.equal(t.coupon.find((c) => c.code === ready.code).usedCount, 0);
  // Two checkouts opened with one code and both paid: kept, and the store is told.
  const [x, y] = [await place(bag('c'), code), await place(bag('c'), code)];
  await pay(x);
  await pay(y);
  assert.equal(x.row().notes, null);
  assert.match(y.row().notes, /REWARD CODE USED TWICE/);

  // ---- No reward for cancelled or returned orders
  await ok('PUT', '/admin/offers', offers);
  const cancelled = await buy(bag('b'));
  await move(cancelled, 'CANCELLED');
  assert.equal(await shown(cancelled), undefined);
  const returned = await buy(bag('b'));
  await move(returned, 'SHIPPED', 'DELIVERED');
  const lost = await shown(returned);
  assert.equal(lost.state, 'ready');
  await move(returned, 'RETURNED');
  assert.equal(await shown(returned), undefined);
  assert.match((await quote(bag('c'), { couponCode: lost.code })).couponError, /not valid/);

  // ---- Expired
  const late = await buy(bag('a'));
  await move(late, 'SHIPPED', 'DELIVERED');
  const lateCode = (await shown(late)).code;
  t.coupon.find((c) => c.code === lateCode).expiresAt = new Date(Date.now() - 1000);
  assert.equal((await shown(late)).state, 'expired');
  assert.match((await quote(bag('c'), { couponCode: lateCode })).couponError, /expired/);

  // A damaged settings row must not stop checkout.
  t.setting.find((s) => s.key === 'offers').value = { reward: 'broken' };
  q = await quote(bag('a', 'b', 'c'));
  assert.deepEqual([q.discount, q.reward], [0, null]);
  console.log('PASS offers off by default, amounts, biggest discount, COD, reward codes, cancel, return, expiry and emails');
} finally {
  server.close();
}
process.exit(0);
