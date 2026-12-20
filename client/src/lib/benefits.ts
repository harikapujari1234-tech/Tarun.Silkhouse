import { Banknote, ShieldCheck, Truck, Repeat2, Headset, Gift, Percent, Heart, Sparkles, Tag, Package, Star, Flower2, Calendar, MapPin } from 'lucide-react';
import { inr } from './format';
import type { Boot } from './types';

export const icons = { Banknote, ShieldCheck, Truck, Repeat2, Headset, Gift, Percent, Heart, Sparkles, Tag, Package, Star, Flower2, Calendar, MapPin };
export type Benefit = { title:string; body:string; icon:keyof typeof icons; link:string; hidden?:boolean; codOnly?:boolean };
export const defaults: Benefit[] = [
  {title:'COD available',body:'20% advance{fee}',icon:'Banknote',link:'/pages/faq',codOnly:true},
  {title:'Secure Checkout',body:'Secure payment options',icon:'ShieldCheck',link:'/pages/faq'},
  {title:'Free Shipping',body:'{shipping}',icon:'Truck',link:'/pages/shipping'},
  {title:'Damage exchanges',body:'After verification',icon:'Repeat2',link:'/pages/returns'},
  {title:'Customer Support',body:'Get in touch with our team',icon:'Headset',link:'/pages/contact'}
];
export function readBenefits(data:Record<string,unknown> = {}) {
  const cards:Benefit[] = Array.isArray(data.cards) ? data.cards.filter(c=>c && typeof c.title==='string' &&
    typeof c.body==='string' && typeof c.link==='string' && Object.prototype.hasOwnProperty.call(icons,c.icon)) : defaults;
  return {cards, enabled:data.enabled!==false, seconds:[30,44,65].includes(Number(data.seconds)) ? Number(data.seconds):44};
}
export function detail(card:Benefit, store:Boot){
  const minimum=store.shipping.freeShippingAbove;
  return card.body.replace('20% advance',(store.cod.advancePercent??20)+'% advance').replaceAll('{shipping}',minimum?'On orders above '+inr(minimum):'On prepaid orders')
    .replaceAll('{fee}',store.cod.fee?' · +'+inr(store.cod.fee):'');
}
export function validLink(url:string){
  if (!url) return true;
  if (/[\\\s]/.test(url)) return false;
  if (/^\/(?!\/)/.test(url)) return true;
  try {return /^https:\/\//i.test(url) && !!new URL(url).hostname} catch {return false}
}
