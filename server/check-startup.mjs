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
const muhurtham = new Set(), soft = new Set(), kanchi = new Set(), vintage = new Set(), uppada = new Set();
db.product.upsert=({create})=>{
  const target=create.collections.create.collectionId;
  assert.equal(target,create.id.startsWith('tsmuhurtham')?'muhurtham-off-white-combinations':create.id.startsWith('tssoft')?'soft-silks':create.id.startsWith('tsuppada')?'uppada-pattu':create.id.startsWith('tsvintage')?'vintage':'kanchipattu');
  assert.equal(create.price,400000);
  assert.equal(create.mrp,600000);
  assert.equal(create.colours.create.stock,5);
  if (!rows.has(create.id)) db.product.create({data:create});
  (target==='muhurtham-off-white-combinations'?muhurtham:target==='soft-silks'?soft:target==='uppada-pattu'?uppada:target==='vintage'?vintage:kanchi).add(create.id);
};
db.productImage.findMany=({where})=>rows.get(where.productId).images.create;
db.collectionProduct.upsert=({create})=>{
  if(create.collectionId==='muhurtham-off-white-combinations'){
    assert(rows.has(create.productId));
    muhurtham.add(create.productId);
    return;
  }
  assert.equal(create.collectionId,create.productId.startsWith('tskanchi')?'vintage':'kanchipattu');
  assert(rows.has(create.productId));
  (create.collectionId==='vintage'?vintage:kanchi).add(create.productId);
};
db.product.updateMany=db.productColour.updateMany=()=>({});
db.page.findMany=()=>[];
db.page.upsert=()=>({});
for(let i=0;i<2;i++){
  await setupDatabase();
  assert.equal(setupState(),'ready');
  assert.equal(catalogueState(),'ready');
  assert.equal(rows.size,285);
  assert.equal(collections.get('vintage').title,'Vintage Kanchipattu');
  assert.equal(muhurtham.size,39);
  const galleries=[...muhurtham].map(id=>rows.get(id).images.create);
  assert.equal(galleries.filter(g=>g.length===4).length,4);
  assert.equal(galleries.filter(g=>g.length===3).length,35);
  const urls=galleries.flat().map(i=>i.url);
  assert.equal(new Set(urls).size,121);
  for(const url of urls) assert(fs.existsSync('../dist/public'+url),url);
  assert.deepEqual(urls.filter(u=>u.startsWith('/muhurtham/')).sort(),fs.readdirSync('../dist/public/muhurtham').map(f=>'/muhurtham/'+f).sort());
  assert.equal(soft.size,20);
  const softPhotos=[...soft].flatMap(id=>{
    const images=rows.get(id).images.create;
    assert.equal(images.length,id==='tssoft7572'?1:3);
    return images.map(image=>image.url);
  });
  assert.equal(new Set(softPhotos).size,58);
  assert.deepEqual(softPhotos.sort(),fs.readdirSync('../dist/public/soft-silks').map(f=>'/soft-silks/'+f).sort());
  assert.equal(uppada.size,19);
  const photosU=[...uppada].flatMap(id=>rows.get(id).images.create.map(image=>image.url));
  assert.equal(new Set(photosU).size,57);
  for(const url of photosU) assert(fs.existsSync('../dist/public'+url),url);
  assert.equal(vintage.size,64);
  assert.equal([...vintage].filter(id=>kanchi.has(id)).length,10);
  const vintageUrls=[...vintage].flatMap(id=>rows.get(id).images.create.map(image=>image.url));
  assert.equal(vintageUrls.length,193);
  assert.equal(new Set(vintageUrls).size,193);
  for(const url of vintageUrls) assert(fs.existsSync('../dist/public'+url),url);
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
  assert.equal(rows.size,285);
}
console.log('Kanchipattu upgrade and retry passed');

// Simulate the pre-rename collection, its original banner and a partially imported catalogue.
const {installVintage}=await import('./src/lib/vintage.ts');
const {portraits}=await import('./src/lib/store-collections.ts');
const vintageRow=collections.get('vintage');
vintageRow.title='Vintage';
db.collection.upsert=({where,update})=>{
  assert.equal(where.handle,'vintage');
  return Object.assign(vintageRow,update);
};
let slides=portraits.map(x=>x.id==='silk-vintage'?{...x,headline:'Vintage',name:'Vintage'}:x);
db.homeSection.findUnique=()=>({data:slides});
db.homeSection.update=({data})=>{slides=data.data};
const original=rows.get('tsvintage001');
original.price=420000;
original.colours.create.stock=2;
keys.delete('vintage_kanchipattu_v1');
await installVintage(db);
await installVintage(db);
assert.equal(slides.find(x=>x.id==='silk-vintage').headline,'Vintage Kanchipattu');
assert.equal(vintageRow.title,'Vintage Kanchipattu');
assert.equal(rows.get(original.id).price,420000);
assert.equal(rows.get(original.id).colours.create.stock,2);
assert.equal(vintage.size,64);
assert.equal(rows.size,285);
console.log('Vintage rename, banner, gallery and stock preservation passed');

// An existing homepage may have a custom selection and order.
const {installUppada}=await import('./src/lib/uppada.ts');
const custom={id:'selection',data:{circleKeys:['vintage','meenakari'],heading:'Handpicked'}};
db.homeSection.findFirst=()=>custom;
db.homeSection.update=({data})=>Object.assign(custom,data);
db.collection.upsert=({where})=>collections.get(where.handle);
const savedU=rows.get('tsuppada7470');
savedU.price=440000;
savedU.colours.create.stock=3;
for (let retry=0;retry<2;retry++) {
  keys.delete('uppada_pattu_v1');
  await installUppada(db);
  assert.deepEqual(custom.data,{circleKeys:['vintage','meenakari','uppada-pattu'],heading:'Handpicked'});
  assert.equal(rows.get(savedU.id).price,440000);
  assert.equal(rows.get(savedU.id).colours.create.stock,3);
  assert.equal(rows.size,285);
}
console.log('Uppada selection and retry passed');

const {installSoftSilks}=await import('./src/lib/soft-silks.ts');
const savedSoft=rows.get('tssoft7476');
savedSoft.price=465000;
savedSoft.colours.create.stock=2;
db.collection.upsert=({where})=>collections.get(where.handle);
keys.delete('soft_silks_v1');
await installSoftSilks(db);
await installSoftSilks(db);
assert.equal(rows.get(savedSoft.id).price,465000);
assert.equal(rows.get(savedSoft.id).colours.create.stock,2);
assert.equal(rows.size,285);
console.log('Soft Silks photo coverage, stock and retry passed');
