import fs from 'node:fs';
// Run in isolation with node --import tsx check-startup.mjs
import assert from 'node:assert/strict';
process.env.DATABASE_URL='mysql://test:test@127.0.0.1:1/test';
process.env.AUTO_SETUP='true';
const {prisma:db}=await import('./src/db.ts');
const {setupDatabase,setupState,catalogueState}=await import('./src/lib/setup-db.ts');
const keys=new Set(['meena_inventory_v4']);
const rows=new Map();
const collections=new Map();
let deletes=0;
for(const name of ['order','payment','product','cart','productColour','productImage','collection'])
  db[name].deleteMany=()=>{deletes++;throw Error('Unexpected deletion')};
db.$queryRawUnsafe=async()=>[{n:4n}];
db.$transaction=async fn=>fn(db);
db.setting.findUnique=({where})=>keys.has(where.key)?{key:where.key}:null;
db.setting.create=({data})=>keys.add(data.key);
db.setting.upsert=({where})=>keys.add(where.key);
db.homeSection.count=()=>0;
db.homeSection.findFirst=db.homeSection.findUnique=()=>null;
db.homeSection.create=db.homeSection.upsert=()=>({});
db.collection.create=({data})=>{
  const row={id:data.handle,...data};
  collections.set(data.handle,row);return row;
};
db.collection.upsert=({create})=>db.collection.create({data:create});
db.collection.findUnique=({where})=>collections.get(where.handle);
db.collection.findFirst=({where})=>collections.get(where.OR[0].handle);
db.collection.update=({where})=>collections.get(where.id??where.handle);
db.category.upsert=()=>({id:'meena'});
db.product.findMany=({where})=>where.OR?[...rows.values()]:[];
db.product.create=({data})=>{assert(!rows.has(data.id));rows.set(data.id,data)};
db.product.count=()=>[...rows.keys()].filter(id=>id.startsWith('tsmeena')).length;
const kanchi = new Set();
db.product.upsert=({create})=>{
  assert.equal(create.collections.create.collectionId,'kanchipattu');
  assert.equal(create.price,400000);
  assert.equal(create.mrp,600000);
  assert.equal(create.colours.create.stock,5);
  if (!rows.has(create.id)) db.product.create({data:create});
  kanchi.add(create.id);
};
db.productImage.findMany=({where})=>rows.get(where.productId).images.create;
db.collectionProduct.upsert=({create})=>{
  assert.equal(create.collectionId,'kanchipattu');
  assert(rows.has(create.productId));
  kanchi.add(create.productId);
};
db.product.updateMany=db.productColour.updateMany=()=>({});
db.page.findMany=()=>[];
db.page.upsert=()=>({});
for(let i=0;i<2;i++){
  await setupDatabase();
  assert.equal(setupState(),'ready');
  assert.equal(catalogueState(),'ready');
  assert.equal(rows.size,151);
  assert.equal(kanchi.size,54);
  const photos = [...kanchi].flatMap(id=>rows.get(id).images.create.map(image=>image.url));
  assert.equal(photos.length,162);
  assert.equal(new Set(photos).size,162);
  for(const url of photos) assert(fs.existsSync('../dist/public'+url),url);
  assert.equal(rows.get('tsmeena6720').colours.create.stock,5);
  assert.equal(deletes,0);
  assert(keys.has('setup_done'));
}
console.log('Stale v4 marker, missing homepage, startup and repeat startup passed');

// Also upgrade a shop with a single Rose Pink view and a partially completed import.
const {installKanchipattu}=await import('./src/lib/kanchipattu.ts');
const rose=rows.get('tsmeena81075');
rose.images.create.splice(1);
rose.colours.create.stock=2;
const saved=rows.get('tskanchi000');
saved.price=390000;
saved.colours.create.stock=1;
db.productImage.upsert=({create})=>{
  assert.equal(create.productId,rose.id);
  rose.images.create.push(create);
};
for(let retry=0;retry<2;retry++){
  keys.delete('kanchipattu_photos_v1');
  await installKanchipattu(db);
  assert.equal(rose.images.create.length,3);
  assert.equal(rose.colours.create.stock,2);
  assert.equal(rows.get(saved.id).price,390000);
  assert.equal(rows.get(saved.id).colours.create.stock,1);
  assert.equal(rows.size,151);
}
console.log('Kanchipattu upgrade and retry passed');
