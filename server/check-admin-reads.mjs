import {DatabaseSync} from 'node:sqlite';
import {PrismaMariaDb} from '@prisma/adapter-mariadb';
import express from 'express';
import assert from 'node:assert/strict';
process.env.DATABASE_URL='mysql://test:test@127.0.0.1:1/main';
process.env.ADMIN_EMAILS='owner@example.org';
const db=new DatabaseSync(':memory:');
db.exec(`
create table Product(id,name,slug,fabric,price,mrp,isActive,isPinned,sortOrder,popularity,createdAt);
create table ProductColour(id,productId,colourName,hex,stock,sortOrder);
create table CollectionProduct(productId,collectionId);
create table Collection(id,title);
create table ProductImage(id,productId,url,sortOrder);
create table Setting(key,value);
create table "Order"(id,email,total,paymentMethod,shipState,status,createdAt);
create table OrderItem(id,orderId,productId,qty);
create table Payment(id,orderId,refundedAmount);
create table WishlistItem(id,productId);
create table CartItem(id,productId,qty);
insert into Setting values ('trash:p2','true'),('spec:p1','{"cost":2500}');
insert into Collection values ('c','Silks');
insert into "Order" values ('o','buyer@example.org',400000,'COD','AP','PLACED','2026-12-05');
insert into OrderItem values ('i','o','p1',1);
insert into Payment values ('r','o',10000);
insert into WishlistItem values ('w','p1');
insert into CartItem values ('cart','p1',2);
`);
for(let i=1;i<=288;i++) db.exec(`
 insert into Product values ('p${i}','Ivory${i}','s${i}','Silk',400000,600000,1,0,${i},0,'2026-12-01');
 insert into ProductColour values ('v${i}','p${i}','White','#ffffff',5,0);
 insert into CollectionProduct values ('p${i}','c');
 insert into ProductImage values ('b${i}','p${i}','second',1),('a${i}','p${i}','cover',0);
`);
// Run Prisma-generated SQL against an isolated in-memory fixture.
PrismaMariaDb.prototype.connect=async()=>({
 provider:'mysql',adapterName:'@prisma/adapter-mariadb',dispose:async()=>{},
 getConnectionInfo:()=>({schemaName:'main',supportsRelationJoins:false}),
 async queryRaw({sql,args}){
   const stmt=db.prepare(sql);
   stmt.setReturnArrays(true);
   const rows=stmt.all(...args.map(a=>a instanceof Date?a.toISOString():a));
   const columnNames=stmt.columns().map(c=>c.name);
   return {rows,columnNames,columnTypes:columnNames.map((_,i)=>typeof rows[0]?.[i]==='number'?0:7)};
 }
});
const {workspace}=await import('./src/routes/admin/workspace.ts');
const {adminCatalog}=await import('./src/routes/admin/catalog.ts');
const {errorHandler}=await import('./src/lib/errors.ts');
const server=express().use((req,res,next)=>{req.user={email:'owner@example.org'};next()}).use(workspace,adminCatalog,errorHandler).listen(0,'127.0.0.1');
await new Promise(r=>server.once('listening',r));
async function get(path){
 const res=await fetch('http://127.0.0.1:'+server.address().port+path);
 const data=await res.json();assert.equal(res.status,200,JSON.stringify(data.error));return data;
}
try{
 const {items}=await get('/products');
 assert.equal(items.length,288);assert.equal(items[0].image,'cover');assert.equal(items[0].stock,5);
 assert.equal(items[1].trashed,true);assert.equal(items[0].price,4000);
 const r=await get('/reports?month=2026-12');
 assert.equal(r.catalog.length,288);assert.equal(r.revenue,390000);assert.equal(r.cost,250000);
 assert.equal(r.catalog[0].wishes,1);assert.equal(r.catalog[0].inCarts,2);
 assert.deepEqual(r.collections,[['Silks',1]]);
 assert.equal((await get('/reports?month=2026-11')).orders,0);
 console.log('PASS products, reports, empty month');
}finally{server.close();db.close()}
