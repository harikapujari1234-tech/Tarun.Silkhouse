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
db.product.count=()=>rows.size;
db.product.updateMany=db.productColour.updateMany=()=>({});
db.page.findMany=()=>[];
db.page.upsert=()=>({});
for(let i=0;i<2;i++){
  await setupDatabase();
  assert.equal(setupState(),'ready');
  assert.equal(catalogueState(),'ready');
  assert.equal(rows.size,100);
  assert.equal(rows.get('tsmeena6720').colours.create.stock,5);
  assert.equal(deletes,0);
  assert(keys.has('setup_done'));
}
console.log('Stale v4 marker, missing homepage, startup and repeat startup passed');
