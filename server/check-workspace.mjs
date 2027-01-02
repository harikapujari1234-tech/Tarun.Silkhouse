import assert from 'node:assert/strict';
import express from 'express';
process.env.DATABASE_URL = 'mysql://test:test@127.0.0.1:1/test';
process.env.ADMIN_EMAILS = 'owner@example.org';
const { prisma: db } = await import('./src/db.ts');
const { workspace } = await import('./src/routes/admin/workspace.ts');
const { errorHandler } = await import('./src/lib/errors.ts');
const { paymentPlan } = await import('./src/lib/payment-plan.ts');
assert.deepEqual(paymentPlan(450000, true, 400000), { advance: 80000, dueNow: 80000, dueLater: 370000 });
assert.deepEqual(paymentPlan(1050000, true, 1000000, 25), { advance: 250000, dueNow: 250000, dueLater: 800000 });
assert.deepEqual(paymentPlan(400000, false, 400000), { advance: 0, dueNow: 400000, dueLater: 0 });
let price = 400000,
  stock = 5;
const settings = new Map([['access:staff@example.org', 'orders']]);
db.setting.findUnique = async ({ where }) => (settings.has(where.key) ? { value: settings.get(where.key) } : null);
db.setting.upsert = async ({ create }) => settings.set(create.key, create.value);
db.setting.delete = async ({ where }) => settings.delete(where.key);
db.setting.create = async ({ data }) => settings.set(data.key, data.value);
db.$transaction = async (fn) => {
  const old = price;
  try {
    return await fn(db);
  } catch (e) {
    price = old;
    throw e;
  }
};
db.product.updateMany = async ({ where, data }) => {
  if (where.price !== price) return { count: 0 };
  price = data.price;
  return { count: 1 };
};
db.productColour.count = async () => 0;
db.productColour.updateMany = async ({ where, data }) => {
  if (where.stock !== stock) return { count: 0 };
  stock = data.stock;
  return { count: 1 };
};
const app = express()
  .use(express.json())
  .use((req, res, next) => {
    req.user = { email: req.get('staff') ? 'staff@example.org' : 'owner@example.org', id: '1' };
    next();
  })
  .use(workspace)
  .use(errorHandler);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const before = { id: 'a', price: 4000, mrp: 6000, stock: { red: 5 } },
  after = { ...before, price: 4400, stock: { red: 4 } };
async function test(action, expected, staff = false) {
  const r = await fetch('http://127.0.0.1:' + server.address().port + '/inventory/' + action, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(staff ? { staff: 'yes' } : {}) },
    body: JSON.stringify({ changes: [{ before, after }] }),
  });
  assert.equal(r.status, expected, await r.text());
}
try {
  await test('save', 403, true);
  await test('save', 200);
  assert.deepEqual([price, stock], [440000, 4]);
  await test('save', 409);
  stock = 3;
  await test('undo', 409);
  assert.deepEqual([price, stock], [440000, 3]);
  stock = 4;
  await test('undo', 200);
  assert.deepEqual([price, stock], [400000, 5]);
  console.log('Passed pricing, permissions, stock conflicts and undo');
} finally {
  server.close();
}
