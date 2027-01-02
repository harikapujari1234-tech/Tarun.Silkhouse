import assert from 'node:assert/strict';
import express from 'express';
import path from 'node:path';
process.env.DATABASE_URL = 'mysql://test:test@127.0.0.1:1/test';
process.env.PUBLIC_URL = 'https://tarunsilks.com';
const { prisma } = await import('./src/db.ts');
const { catalog } = await import('./src/routes/catalog.ts');
const { adminStore } = await import('./src/routes/admin/store.ts');
const { htmlHandler, seo } = await import('./src/routes/seo.ts');
const saved = new Map();
prisma.page.findUnique = async ({where}) => saved.get(where.slug) || null;
prisma.page.findMany = async () => [...saved.values()];
prisma.page.upsert = async ({create}) => { saved.set(create.slug,create); return create; };
prisma.setting.findMany = async () => [{key:'store',value:{storeName:'Test shop',phone:'9876543210',email:'shop@example.org',address:'Test address'}}];
prisma.collection.findMany = async () => [];
prisma.product.findMany = async () => [{name:'Sample saree',slug:'sample',price:400000}];
const app = express();
app.use(express.json());
app.use('/api/admin',adminStore);
app.use('/api',catalog);
app.use(seo);
app.get('*',htmlHandler(path.resolve('../dist/public')));
const server=app.listen(0,'127.0.0.1');
await new Promise(resolve => server.once('listening',resolve));
const url='http://127.0.0.1:'+server.address().port;
const read = async route => {
  const r=await fetch(url+route);
  assert.equal(r.status,200,route);
  return r.text();
};
try {
  const links=['about','contact','privacy','terms','refunds','faq','returns','shipping','saree-care'];
  const sitemap=await read('/sitemap.xml');
  const home=await read('/');
  for (const slug of links) {
    const route='/pages/'+slug;
    const {page}=JSON.parse(await read('/api'+route));
    assert.ok(page.body.length>100);
    assert.doesNotMatch(page.body.replace(/<[^>]+>/g,''),/[*#`]/,slug+' shows formatting symbols');
    assert.ok(home.includes(route) && sitemap.includes(route));
    const html=await read(route);
    assert.ok(html.includes('<h1>') && html.includes('<p>'),route);
    if (slug==='contact') assert.ok(html.includes('shop@example.org') && html.includes('Test address'));
  }
  assert.match(await read('/shop'),/₹4,000/);
  // Older saved copies are replaced once; later admin edits stay.
  const { installPolicies } = await import('./src/lib/policies.ts');
  const flags=new Map();
  const tx={
    setting:{findUnique:async({where})=>flags.get(where.key)||null,create:async({data})=>flags.set(data.key,data)},
    page:{findMany:async()=>[...saved.values()],update:async({where,data})=>saved.set(where.slug,{...saved.get(where.slug),...data})},
  };
  prisma.$transaction=async run=>run(tx);
  saved.set('returns',{slug:'returns',title:'Old',body:'<p>Old text</p>',seoTitle:'Old'});
  await installPolicies();
  assert.match(saved.get('returns').body,/48 hours of delivery/);
  assert.equal([...flags.values()][0].value.old[0].body,'<p>Old text</p>');
  saved.get('returns').body='<p>Edited by admin</p>';
  await installPolicies();
  assert.equal(saved.get('returns').body,'<p>Edited by admin</p>');
  saved.clear();
  assert.equal(saved.size,0);
  const response=await fetch(url+'/api/admin/pages/about',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({title:'About',body:'<p>Custom text</p><script>alert(0)</script>'})});
  assert.equal(response.status,200);
  const updated=await read('/pages/about');
  assert.ok(updated.includes('Custom text') && !updated.includes('alert(0)'));
  const {items}=JSON.parse(await read('/api/admin/pages'));
  assert.equal(items.filter(p=>p.slug==='about').length,1);
  assert.equal(items.length,links.length);
  console.log('PASS pages, sitemap, contact, INR pricing, admin overrides and sanitisation');
} finally { server.close(); }
