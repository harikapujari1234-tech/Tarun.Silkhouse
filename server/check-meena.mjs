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
    findMany: () => [...products.values()].map(({id,slug})=>({id,slug})),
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
assert.equal(products.size,114);
assert.deepEqual(catalogueError(),{stage:'meenakari-seafoam-6720',code:'P2002'});
const first = products.get('tsmeena6717');
first.price = 375000;
first.colours.create.stock = 0;
fail = false;
await installMeena(db);
await installMeena(db);
assert.equal(catalogueError(),undefined);
assert.equal(products.size,115);
assert.equal(products.get(first.id).price,375000);
assert.equal(products.get(first.id).colours.create.stock,0);
const urls = new Set([...products.values()].flatMap(p=>p.images.create.map(i=>i.url)));
assert.equal(urls.size,339);
for (const id of [81000,81065,81225]) assert(!products.has('tsmeena'+id));
for (const id of [6783,81060,81075,81080,81215]) assert(products.has('tsmeena'+id));
for (const url of urls) assert(fs.existsSync('../dist/public'+url));
console.log('Partial failure, recovery, photos and repeat import passed');

// Upgrade a v6 gallery whose new body view comes before both existing images.
settings.delete('meena_inventory_v8');
settings.add('meena_inventory_v6');
const cached = {id:'tsmeena81170',slug:'meenakari-sky-blue-81170',images:[
  {id:'a',url:'/meena/81170.webp'}, {id:'b',url:'/meena/81171.webp'},
  {id:'custom',url:'/uploads/custom.webp'}
]};
const originalFind = db.product.findMany;
db.product.findMany = () => originalFind().map(row => row.id===cached.id ? cached : row);
let upgrades=0;
db.product.update = ({where,data}) => {
  upgrades++;
  assert.equal(where.id,cached.id);
  assert(!('price' in data || 'mrp' in data || 'stock' in data.colours.updateMany.data));
  assert.deepEqual(data.images.update.map(x=>x.where.id),['a','b']);
  assert.deepEqual([...data.images.update.map(x=>x.data),...data.images.create].map(x=>x.url),
    ['/meena/82028.webp','/meena/81170.webp','/meena/81171.webp']);
};
await installMeena(db);
await installMeena(db);
assert.equal(upgrades,1);

// Upgrade the live v7 catalogue without rewriting old galleries or their stock.
settings.delete('meena_inventory_v8');
settings.add('meena_inventory_v7');
for (const id of products.keys()) if (id.startsWith('tsmeena876')) products.delete(id);
assert.equal(products.size,100);
await installMeena(db);
await installMeena(db);
assert.equal(products.size,115);
assert.equal(upgrades,1);
assert.equal(products.get(first.id).colours.create.stock,0);
console.log('Meena work v7 upgrade passed');
