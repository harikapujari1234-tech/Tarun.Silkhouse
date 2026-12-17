import { installMeena, catalogueError } from './src/lib/meena.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';

let fail = true;
const products = new Map();
const settings = new Set(['meena_6717_6785_v1','meena_inventory_v4','meena_inventory_v5']);
const collection = { id: 'meenakari' };
const db = {
  setting: {upsert: ({create}) => settings.add(create.key), findUnique: ({where}) => settings.has(where.key), create: ({data}) => settings.add(data.key)},
  collection: {findUnique: () => collection, upsert: () => collection},
  category: {upsert: () => collection},
  collectionProduct: {upsert: ({create}) => assert(products.has(create.productId))},
  product: {
    updateMany: ({where,data}) => {
      assert.deepEqual(where.id.in,['tsmeena81000','tsmeena81065','tsmeena81225']);
      assert.equal(data.isActive,false);
    },
    findMany: () => [...products.values()],
    count: () => products.size,
    create: ({data}) => {
      if (fail && data.id === 'tsmeena6720') throw Object.assign(new Error('test'), {code:'P2002'});
      assert(!products.has(data.id));
      assert.equal(data.price,400000);
      assert.equal(data.mrp,600000);
      assert.equal(data.colours.create.stock,5);
      assert.equal(data.collections.create.collectionId,collection.id);
      assert(data.images.create.length >= 1 && data.images.create.length <= 4);
      products.set(data.id,data);
    }
  }
};
await assert.rejects(installMeena(db), /test/);
assert.equal(products.size,88);
assert.deepEqual(catalogueError(),{stage:'meenakari-seafoam-6720',code:'P2002'});
const first = products.get('tsmeena6717');
first.price = 375000;
first.colours.create.stock = 0;
fail = false;
await installMeena(db);
await installMeena(db);
assert.equal(catalogueError(),undefined);
assert.equal(products.size,89);
assert.equal(products.get(first.id).price,375000);
assert.equal(products.get(first.id).colours.create.stock,0);
const urls = new Set([...products.values()].flatMap(p=>p.images.create.map(i=>i.url)));
assert.equal(urls.size,196);
for (const id of [81000,81065,81225]) assert(!products.has('tsmeena'+id));
for (const id of [6783,81060,81075,81080,81215]) assert(products.has('tsmeena'+id));
for (const url of urls) assert(fs.existsSync('../dist/public'+url));
console.log('Partial failure, recovery, photos and repeat import passed');
