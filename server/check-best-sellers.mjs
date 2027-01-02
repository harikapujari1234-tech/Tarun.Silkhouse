import assert from 'node:assert/strict';
import express from 'express';
process.env.DATABASE_URL = 'mysql://test:test@127.0.0.1:1/test';
process.env.ADMIN_EMAILS = 'owner@example.org';
const { prisma: db } = await import('./src/db.ts');
const { workspace } = await import('./src/routes/admin/workspace.ts');
const { adminStore } = await import('./src/routes/admin/store.ts');
const { catalog } = await import('./src/routes/catalog.ts');
const { errorHandler } = await import('./src/lib/errors.ts');

const product = (id, { stock = 5, isActive = true } = {}) => ({
  id, slug: id, name: id, fabric: 'Silk', work: null, price: 100000, mrp: 200000, handloomMark: false, isActive,
  createdAt: new Date(), images: [], colours: [{ id: 'c' + id, colourName: 'Red', hex: '#f00', stock }],
});
const products = [product('a'), product('b'), product('c'), product('hidden', { isActive: false }), product('soldout', { stock: 0 })];
let sales = [{ productId: 'c' }, { productId: 'soldout' }, { productId: 'a' }];
const settings = new Map([['access:cat@example.org', 'catalogue'], ['access:orders@example.org', 'orders']]);
db.setting.findUnique = async ({ where }) => (settings.has(where.key) ? { value: settings.get(where.key) } : null);
db.setting.upsert = async ({ where, update }) => settings.set(where.key, update.value);
db.setting.create = async () => {};
db.orderItem.groupBy = async () => sales;
db.product.findMany = async ({ where }) => products.filter((p) =>
  where.id.in.includes(p.id) && (!where.isActive || p.isActive) && (!where.colours || p.colours.some((c) => c.stock > 0)));

const server = express()
  .use(express.json())
  .use(catalog)
  .use('/admin', (req, _res, next) => { req.user = { email: req.get('as') ?? 'owner@example.org', id: '1' }; next(); }, workspace, adminStore)
  .use(errorHandler)
  .listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = 'http://127.0.0.1:' + server.address().port;
const shown = async () => (await (await fetch(base + '/best-sellers')).json()).items.map((p) => p.id);
const save = async (body, as = 'owner@example.org') => {
  const r = await fetch(base + '/admin/best-sellers', { method: 'PUT', headers: { 'content-type': 'application/json', as }, body: JSON.stringify(body) });
  return { status: r.status, data: await r.json() };
};
try {
  assert.deepEqual(await shown(), ['c', 'a'], 'nothing saved yet: real sales, available sarees only');

  const on = await save({ enabled: true, productIds: ['b', 'a', 'b', 'missing', 'hidden', 'soldout'] });
  assert.equal(on.status, 200);
  assert.deepEqual(on.data, { enabled: true, productIds: ['b', 'a', 'hidden', 'soldout'], orderedCount: 2 });
  assert.deepEqual(await shown(), ['b', 'a'], 'on: picks in the chosen order, without hidden or sold-out sarees');

  await save({ enabled: false, productIds: ['b', 'a'] });
  assert.deepEqual(await shown(), ['c', 'a'], 'off: real sales again');
  const read = await (await fetch(base + '/admin/best-sellers')).json();
  assert.deepEqual(read, { enabled: false, productIds: ['b', 'a'], orderedCount: 2 }, 'off: picks are kept');

  await save({ enabled: true, productIds: ['soldout'] });
  assert.deepEqual(await shown(), ['c', 'a'], 'on with nothing to show: real sales');
  sales = [];
  await save({ enabled: false, productIds: ['b'] });
  assert.deepEqual(await shown(), [], 'off with no orders: empty');

  const before = structuredClone(settings.get('best_sellers'));
  assert.ok([400, 422].includes((await save({ enabled: 'yes', productIds: [] })).status));
  assert.ok([400, 422].includes((await save({ enabled: true, productIds: Array.from({ length: 25 }, (_, i) => 'p' + i) })).status));
  assert.equal((await save({ enabled: true, productIds: ['a'] }, 'orders@example.org')).status, 403);
  assert.deepEqual(settings.get('best_sellers'), before, 'refused requests change nothing');
  assert.equal((await save({ enabled: true, productIds: ['a'] }, 'cat@example.org')).status, 200);
  console.log('PASS best-seller picks, switch, fallbacks, validation and permissions');
} finally {
  server.close();
}
