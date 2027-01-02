// The live MariaDB rejects the SQL Prisma writes for startsWith/contains/endsWith: LIKE CONCAT(?, '%').
// This runs the real routes on an in-memory copy of the schema that rejects it in the same way.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import express from 'express';
Object.assign(process.env, { DATABASE_URL: 'mysql://test:test@127.0.0.1:1/main', ADMIN_EMAILS: 'owner@example.org' });

const raw = new DatabaseSync(':memory:');
raw.exec('PRAGMA foreign_keys=OFF');
for (const [, name, body] of fs.readFileSync(new URL('./prisma/init.sql', import.meta.url), 'utf8').matchAll(/CREATE TABLE (?:IF NOT EXISTS )?`(\w+)` \(([\s\S]*?)\n\)/g)) {
  const columns = body.split('\n').map((l) => l.trim().replace(/,$/, '')).filter((l) => l.startsWith('`'))
    .map((l) => l.replace(/ENUM\([^)]*\)/i, 'TEXT').replace(/CURRENT_TIMESTAMP\(3\)/gi, 'CURRENT_TIMESTAMP'));
  const key = body.match(/PRIMARY KEY \([^)]*\)/)?.[0];
  raw.exec(`CREATE TABLE "${name}" (${[...columns, key].filter(Boolean).join(',')})`);
}
const arg = (a) => (a instanceof Date ? a.toISOString() : typeof a === 'boolean' ? Number(a) : a);
const live = (sql) => {
  if (/LIKE CONCAT\(/i.test(sql)) throw new Error('Rejected by the live database: ' + sql.slice(-90));
};
const queries = {
  provider: 'mysql', adapterName: '@prisma/adapter-mariadb',
  async queryRaw({ sql, args }) {
    live(sql);
    const stmt = raw.prepare(sql);
    stmt.setReturnArrays(true);
    const rows = stmt.all(...args.map(arg)), columnNames = stmt.columns().map((c) => c.name);
    return { rows, columnNames, columnTypes: columnNames.map((_, i) => (rows.some((r) => typeof r[i] === 'number') ? 0 : 7)) };
  },
  async executeRaw({ sql, args }) {
    live(sql);
    return Number(raw.prepare(sql).run(...args.map(arg)).changes);
  },
};
PrismaMariaDb.prototype.connect = async () => ({
  ...queries, dispose: async () => {}, getConnectionInfo: () => ({ schemaName: 'main', supportsRelationJoins: false }),
  startTransaction: async () => ({ ...queries, options: { usePhantomQuery: true }, commit: async () => {}, rollback: async () => {} }),
});

const { prisma } = await import('./src/db.ts');
const { workspace } = await import('./src/routes/admin/workspace.ts');
const { adminOrders } = await import('./src/routes/admin/orders.ts');
const { adminCatalog } = await import('./src/routes/admin/catalog.ts');
const { catalog } = await import('./src/routes/catalog.ts');
const { errorHandler } = await import('./src/lib/errors.ts');

const order = (n, name) => ({
  id: 'o' + n, number: 'TS-' + n, idempotencyKey: 'k' + n, email: name.toLowerCase() + '@example.org', phone: '90000000' + n, status: 'DELIVERED',
  paymentMethod: 'COD', subtotal: 100, total: 100, shipName: name, shipLine1: '1 Street', shipCity: 'Guntur', shipState: 'AP', shipPincode: '522001',
  createdAt: new Date(Date.UTC(2026, 0, n)),
});
for (let n = 10; n < 50; n++) await prisma.order.create({ data: order(n, n % 2 ? 'Lakshmi' : 'Ravi') });
await prisma.user.create({ data: { firebaseUid: 'u', email: 'lakshmi@example.org', name: 'Lakshmi' } });
await prisma.user.create({ data: { firebaseUid: 'v', email: 'ravi@example.org', name: null } });
for (const [id, name] of [['p1', 'Gold Kanchi 100% Silk'], ['p2', 'Blue Cotton']])
  await prisma.product.create({ data: { id, slug: id, name, description: '', fabric: 'Silk', care: '', occasions: [], price: 100, mrp: 100 } });
await prisma.collection.create({ data: { id: 'c1', handle: 'soft-silks', title: 'Soft Silks' } });
const setting = (key, value) => prisma.setting.create({ data: { key, value } });
await setting('access:staff@example.org', 'orders');
await setting('accessory', 'not a role');
await setting('exchange:o11', { stage: 'Requested', reason: 'Other', requestedAt: '2026-02-01', updatedAt: '2026-02-01' });
for (let n = 100; n < 225; n++) await setting('audit:' + n, { n });
for (let n = 100; n < 125; n++) await setting('history:' + n, { n });

const server = express().use(express.json(), (req, _res, next) => { req.user = { id: 'u', email: 'owner@example.org', isAdmin: true }; next(); })
  .use('/admin', workspace, adminOrders, adminCatalog).use(catalog, errorHandler).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = 'http://127.0.0.1:' + server.address().port;
const failed = [];
async function check(url, test) {
  try {
    const r = await fetch(base + url), data = await r.json();
    assert.equal(r.status, 200, JSON.stringify(data.error));
    test(data);
  } catch (e) {
    failed.push(`${url}: ${e.message.split('\n')[0].slice(0, 220)}`);
  }
}
await check('/admin/access', (d) => assert.deepEqual(d, { 'staff@example.org': 'orders' }));
await check('/admin/returns', (d) => assert.deepEqual(d.items.map((i) => [i.orderNumber, i.stage]), [['TS-11', 'Requested']]));
await check('/admin/activity', (d) => assert.deepEqual([d.length, d[0].n, d[99].n], [100, 224, 125]));
await check('/admin/inventory/log', (d) => assert.deepEqual([d.length, d[0].n, d[19].n], [20, 124, 105]));
await check('/admin/orders?q=LAKSH', (d) => assert.deepEqual([d.total, d.pages, d.items.length, d.items[0].number], [20, 1, 20, 'TS-49']));
await check('/admin/orders?q=example.org&page=2', (d) => assert.deepEqual([d.total, d.pages, d.items.length, d.items[0].number], [40, 2, 10, 'TS-19']));
await check('/admin/orders?q=TS-12&status=PLACED', (d) => assert.equal(d.total, 0));
await check('/admin/orders', (d) => assert.deepEqual([d.total, d.items.length], [40, 30]));
await check('/admin/customers?q=laksh', (d) => assert.deepEqual(d.items.map((u) => u.email), ['lakshmi@example.org']));
await check('/admin/products?q=100%25', (d) => assert.deepEqual(d.items.map((p) => p.id), ['p1']));
await check('/search/suggest?q=soft', (d) => assert.deepEqual(d.collections.map((c) => c.handle), ['soft-silks']));

// Keep the rejected filters from coming back.
const dir = new URL('./src/', import.meta.url);
for (const f of fs.readdirSync(dir, { recursive: true })) {
  const file = String(f).split(path.sep).join('/');
  if (file.startsWith('generated/') || !file.endsWith('.ts')) continue;
  fs.readFileSync(new URL(file, dir), 'utf8').split('\n').forEach((line, i) => {
    if (/\b(startsWith|endsWith|contains):/.test(line)) failed.push(`src/${file}:${i + 1} uses a filter the live database rejects`);
  });
}
server.close();
assert.deepEqual(failed, []);
console.log('PASS returns, team roles, activity, stock history and every search box');
