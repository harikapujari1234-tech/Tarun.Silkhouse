import assert from 'node:assert/strict';
import express from 'express';
import {prisma} from './src/db.ts';
import {catalog} from './src/routes/catalog.ts';
import {errorHandler} from './src/lib/errors.ts';
const p={id:'tsmeena6720', slug:'seafoam-new', name:'Seafoam', price:400000, isActive:true,
  images:[{url:'/meena/6720.webp',colourId:null}], colours:[{id:'variant',stock:5,colourName:'Seafoam',priceDelta:0}]};
prisma.product.findUnique=async ({where})=>where.id===p.id||where.slug===p.slug?p:null;
const app=express().use('/api',catalog).use(errorHandler);
const server=app.listen(0,'127.0.0.1');
await new Promise(resolve=>server.once('listening',resolve));
try {
  const query=(slug='meenakari-seafoam-6720')=>fetch('http://127.0.0.1:'+server.address().port+'/api/inventory/'+slug);
  const res=await query();
  assert.match(res.headers.get('cache-control'),/no-store/);
  const {product}=await res.json();
  assert.equal(product.colours[0].inStock,true);
  assert.equal(product.colours[0].id,'variant');
  assert.equal(product.price,400000);
  p.colours[0].stock=0;
  assert.equal((await (await query(p.slug)).json()).product.soldOut,true);
  p.isActive=false;
  assert.equal((await query()).status,404);
  assert.equal((await query('unknown-6720')).status,404);
  console.log('Inventory HTTP checks passed');
} finally {server.close()}
