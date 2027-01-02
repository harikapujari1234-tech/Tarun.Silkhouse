// COD: only the advance is charged online; the balance and the COD fee are due on delivery.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import nodemailer from 'nodemailer';
import PDFDocument from 'pdfkit';
Object.assign(process.env, {
  DATABASE_URL: 'mysql://test:test@127.0.0.1:1/test',
  RAZORPAY_KEY_ID: 'check-key',
  RAZORPAY_KEY_SECRET: 'check-secret',
  SMTP_HOST: '127.0.0.1',
  SMTP_USER: 'check',
  SMTP_PASS: 'check',
  ORDER_ALERT_EMAIL: '',
});
const mails = [];
nodemailer.createTransport = () => ({ sendMail: async (m) => mails.push(m) });

const { prisma: db } = await import('./src/db.ts');
const { checkout, publicOrder } = await import('./src/routes/checkout.ts');
const { razorpay } = await import('./src/lib/razorpay.ts');
const { renderInvoice } = await import('./src/lib/invoice.ts');
const { sendOrderConfirmation } = await import('./src/lib/mail.ts');
const { getSettings } = await import('./src/lib/settings.ts');
const { errorHandler } = await import('./src/lib/errors.ts');

// ---- One saree, one order, kept in memory
const product = { id: 'p1', slug: 's', name: 'Silk', price: 400000, mrp: 500000, isActive: true, images: [], falloPicoPrice: null, stitchingPrice: null };
const colour = { id: 'c1', productId: 'p1', colourName: 'Red', priceDelta: 0, stock: 5, images: [], product };
let order = null;
db.setting.findUnique = async () => null; // both offers off
db.setting.findMany = async () => [{ key: 'cod', value: { enabled: true, fee: 50000, advancePercent: 20, maxOrder: 100000000 } }];
db.coupon.findUnique = async () => null;
db.productColour.findMany = async () => [colour];
db.productColour.updateMany = async () => ({ count: 1 });
db.order.findUnique = async ({ where }) => (order && (where.id === order.id || where.idempotencyKey === order.idempotencyKey) ? order : null);
db.order.create = async ({ data }) => {
  order = { ...data, id: 'o1', createdAt: new Date(), stockReleased: false, items: data.items.create, events: [data.events.create] };
  order.payments = data.payments.create.map((p, i) => ({ ...p, id: 'pay' + i, orderId: 'o1', razorpayOrderId: null, refundedAmount: 0 }));
  return order;
};
db.order.update = async ({ data }) => {
  const { events, ...rest } = data;
  order.events.push(events.create);
  return Object.assign(order, rest);
};
db.payment.findUnique = async ({ where }) => order.payments.find((p) => p.razorpayOrderId === where.razorpayOrderId) ?? null;
db.payment.updateMany = async ({ where, data }) => {
  const p = order.payments.find((x) => x.id === where.id);
  Object.assign(p, data);
  return { count: 1 };
};
db.$queryRaw = async () => [];
db.$transaction = async (fn) => fn(db);

// ---- Razorpay, without the network
let charged = null;
razorpay().orders.create = async ({ amount }) => ((charged = amount), { id: 'rzp_order' });
razorpay().payments.fetch = async () => ({ id: 'rzp_pay', order_id: 'rzp_order', status: 'captured', amount: charged, currency: 'INR' });

const app = express();
app.use(express.json(), checkout, errorHandler);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const post = async (path, body) => {
  const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: r.status, body: await r.json() };
};
const pdfText = async (o) => {
  const original = PDFDocument.prototype.text;
  const seen = [];
  PDFDocument.prototype.text = function (t, ...rest) {
    seen.push(String(t));
    return original.call(this, t, ...rest);
  };
  try {
    await renderInvoice(o, await getSettings(), 'invoice');
  } finally {
    PDFDocument.prototype.text = original;
  }
  return seen.join('|');
};

try {
  const bag = { items: [{ productId: 'p1', colourId: 'c1', qty: 1 }], paymentMethod: 'COD', pincode: '500001' };
  const { quote } = (await post('/checkout/quote', bag)).body;
  assert.deepEqual(
    [quote.total, quote.codFee, quote.advance, quote.dueNow, quote.dueLater],
    [450000, 50000, 80000, 80000, 370000],
    'Rs 4,000 saree: Rs 800 online, Rs 3,700 on delivery',
  );

  const place = {
    ...bag,
    idempotencyKey: 'check-cod-0000000001',
    email: 'buyer@example.org',
    ship: { name: 'Test Buyer', phone: '9000000000', line1: '1 Test Street', city: 'Hyderabad', state: 'Telangana', pincode: '500001' },
    expectedTotal: 450000,
  };
  // A page opened before this change still expects advance + fee: it must refresh, not be charged.
  assert.equal((await post('/checkout/place', { ...place, expectedNow: 130000 })).status, 409);
  assert.equal(charged, null);

  const placed = await post('/checkout/place', { ...place, expectedNow: quote.dueNow });
  assert.equal(placed.status, 200, JSON.stringify(placed.body));
  assert.equal(charged, 80000, 'Razorpay is asked for the advance only');
  assert.equal(placed.body.razorpay.amount, 80000);
  assert.deepEqual(order.payments.map((p) => [p.method, p.amount]), [['RAZORPAY', 80000], ['COD', 370000]]);

  const verified = await post('/checkout/verify', {
    razorpay_order_id: 'rzp_order',
    razorpay_payment_id: 'rzp_pay',
    razorpay_signature: crypto.createHmac('sha256', 'check-secret').update('rzp_order|rzp_pay').digest('hex'),
  });
  assert.equal(verified.status, 200, JSON.stringify(verified.body));
  assert.equal(order.status, 'PLACED');
  assert.ok(!/fee/i.test(order.events.at(-1).note));
  for (let i = 0; i < 50 && !mails.length; i++) await new Promise((r) => setTimeout(r, 20));
  assert.match(mails[0].html, /Advance paid online ₹800 · Due on delivery ₹3,700/);
  const shown = publicOrder(order);
  assert.deepEqual([shown.advance, shown.balance], [80000, 370000]);
  assert.match(await pdfText(order), /Advance paid online\|Rs\. 800\.00\|COD balance\|Rs\. 3,700\.00/);

  // Orders placed before this change paid the fee online and keep their own amounts.
  const older = structuredClone(order);
  older.payments[0].amount = 130000;
  older.payments[1].amount = 320000;
  assert.deepEqual([publicOrder(older).advance, publicOrder(older).balance], [130000, 320000]);
  assert.match(await pdfText(older), /Rs\. 1,300\.00\|COD balance\|Rs\. 3,200\.00/);
  await sendOrderConfirmation(older);
  assert.match(mails.at(-1).html, /Advance paid online ₹1,300 · Due on delivery ₹3,200/);

  // Prepaid is unchanged: everything online, no COD fee.
  const prepaid = (await post('/checkout/quote', { ...bag, paymentMethod: 'RAZORPAY' })).body.quote;
  assert.deepEqual([prepaid.codFee, prepaid.dueNow, prepaid.dueLater], [0, prepaid.total, 0]);
  console.log('COD payment checks passed');
} finally {
  server.close();
}
process.exit(0);
