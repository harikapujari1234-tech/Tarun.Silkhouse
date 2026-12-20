import assert from 'node:assert/strict';
import express from 'express';
import { initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
Object.assign(process.env,{ DATABASE_URL:'mysql://test:test@127.0.0.1:1/test',ADMIN_EMAILS:'owner@example.org',
  FIREBASE_PROJECT_ID:'demo-store',FIREBASE_PRIVATE_KEY:'mock',FIREBASE_CLIENT_EMAIL:'demo@example.org',
  FIREBASE_APP_ID:'demo',FIREBASE_WEB_API_KEY:'demo',FIREBASE_MESSAGING_SENDER_ID:'123',FIREBASE_VAPID_PUBLIC_KEY:'demo' });
const mock = getMessaging(initializeApp({projectId:'demo-store'}));
let sent = [];
mock.sendEachForMulticast = async ({tokens}) => {
  sent.push(...tokens);
  return { successCount: tokens.length, responses: tokens.map(()=>({success:true})) };
};
const {devices,broadcasts}=await import('./src/routes/push.ts');
const {workspace}=await import('./src/routes/admin/workspace.ts');
const {prisma}=await import('./src/db.ts');
const {errorHandler}=await import('./src/lib/errors.ts');
const db=new Map();
prisma.setting.upsert=async ({where,create})=>db.set(where.key,create);
prisma.setting.findUnique=async ({where})=>db.get(where.key);
prisma.setting.findMany=async ()=>[...db.values()];
prisma.setting.deleteMany=async ({where})=>db.delete(where.key);
prisma.setting.create=async()=>{};
const server=express().use(express.json()).use((req,res,next)=>{if(req.get('testemail'))req.user={email:req.get('testemail')};next()})
.use('/push',devices).use('/admin',workspace,broadcasts).use(errorHandler).listen(0,'127.0.0.1');
await new Promise(r=>server.once('listening',r));
try {
  const owner='owner@example.org';
  const request=async(path,body,email=owner,status=200)=>{
    const r=await fetch('http://127.0.0.1:'+server.address().port+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',testemail:email},body:JSON.stringify(body)});
    const result=await r.json();assert.equal(r.status,status,JSON.stringify(result));return result;
  };
  const a='a'.repeat(100), b='b'.repeat(100);
  for (const token of [a,a,b]) await request('/push/subscribe',{token,platform:'Android'},token===a?owner:'');
  const result=await request('/admin/notifications');
  assert.equal(result.devices.length,2);assert(!JSON.stringify(result).includes(a));
  const body={title:'Silks',body:'New arrivals',path:'/shop',test:true};
  await request('/admin/notifications',{...body,path:'//external.com'},owner,400);
  await request('/admin/notifications',body);assert.deepEqual(sent,[a]);sent=[];
  await request('/admin/notifications',{...body,test:false});assert.deepEqual(sent,[a,b]);
  await request('/push/unsubscribe',{token:a});
  assert.equal((await request('/admin/notifications')).devices.length,1);
  const handlers={};let opened,display;
  vm.runInNewContext(readFileSync(new URL('../client/public/sw.js',import.meta.url),'utf8'),{URL,self:{
    location:{origin:'https://example.org'},clients:{openWindow:url=>opened=url},
    registration:{showNotification:(title,opts)=>display=opts},addEventListener:(name,fn)=>handlers[name]=fn}});
  handlers.push({data:{json:()=>({data:body})},waitUntil(){}});
  assert.equal(display.body,'New arrivals');
  for(const path of ['/shop','//external.com']){
    handlers.notificationclick({notification:{data:{path},close(){}},waitUntil(){}});
    assert.equal(opened,'https://example.org'+(path==='/shop'?path:'/'));
  }
  console.log('PASS consent records, guest privacy, test isolation, mock broadcast, opt out, service worker display and safe links');
}finally{server.close()}
