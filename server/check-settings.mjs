import assert from 'node:assert/strict';
import express from 'express';
process.env.DATABASE_URL = 'mysql://test:test@127.0.0.1:1/test';
const { prisma } = await import('./src/db.ts');
const { adminStore } = await import('./src/routes/admin/store.ts');
const { errorHandler } = await import('./src/lib/errors.ts');
const { settingsInput } = await import('./src/lib/settings.ts');
const original = settingsInput.parse({ store: {}, shipping: {}, cod: {} });
let saved = structuredClone(original);
let fail = true;
let calls = 0;
prisma.$transaction = async action => {
  calls++;
  const pending = structuredClone(saved);
  await action({ setting: { async upsert({ where, update }) {
    if (fail && where.key === 'cod') throw Error('Simulated write failure');
    pending[where.key] = update.value;
  } } });
  saved = pending;
};
const app = express();
app.use(express.json(), adminStore, errorHandler);
const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
async function put(body) {
  const r = await fetch('http://127.0.0.1:' + server.address().port + '/settings', {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
  });
  await r.text();
  return r.status;
}
try {
  const changed = structuredClone(original);
  changed.store.storeName = 'Test shop';
  changed.shipping.giftWrapPrice = 9500;
  changed.cod.fee = 12500;
  assert.ok([400,422].includes(await put({ ...changed, cod: {fee:-1} })));
  assert.equal(calls,0);
  assert.equal(await put(changed),500);
  assert.deepEqual(saved,original);
  fail = false;
  assert.equal(await put(changed),200);
  assert.deepEqual(saved, changed);
  console.log('PASS validation, transaction failure and settings save');
} finally { server.close(); }
