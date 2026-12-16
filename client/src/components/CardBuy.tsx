import { ShoppingBag } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { get } from '@/lib/api';
import { waLink } from '@/lib/format';
import type { Product } from '@/lib/types';
import { useBag, useBoot } from '@/store';
import './card-buy.css';

export function CardBuy({slug,price,colourId,soldOut}:{
  slug:string; price:number; colourId?:string|null; soldOut?:boolean
}){
  const [busy,setBusy]=useState(false);
  const button=useRef<HTMLButtonElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const add=useBag(s=>s.add);
  const nav=useNavigate();
  const phone=useBoot(s=>s.boot?.store.whatsapp?.replace(/\D/g,''));
  const path='/products/'+slug;
  async function buy(){
    if(busy || soldOut) return;
    setBusy(true);
    try{
      const {product:p}=await get<{product:Product}>(path);
      if(!button.current) return;
      const c=colourId?p.colours.find(x=>x.id===colourId):p.colours[0];
      // Let shoppers review variant choices and price changes before adding.
      if(!c?.inStock || p.soldOut || (!colourId && p.colours.length>1) || p.price+(c.priceDelta??0)!==price){
        nav(path+(c && colourId?'?colour='+encodeURIComponent(c.id):''));
        return;
      }
      const image=p.images.find(i=>i.colourId===c.id)??p.images[0];
      add({productId:p.id,colourId:c.id,colourName:c.name,name:p.name,slug:p.slug,image:image?.url??null,price,options:{}});
      nav('/checkout');
    }catch{
      dialog.current?.showModal();
    }finally{setBusy(false)}
  }
  return <>
    <button ref={button} className="silk-buy" type="button" disabled={busy || soldOut} onClick={buy}>
      <ShoppingBag size={17} aria-hidden="true"/>{soldOut?'Sold out':busy?'Checking…':'Buy Now'}
    </button>
    <dialog ref={dialog} className="stock-check">
      <h2>Confirm availability</h2>
      <p>We couldn’t check live stock for this saree. Please try again or contact Tarun Silks.</p>
      {phone && phone!=='919999999999'
        ? <a href={waLink(phone,'I would like to buy this saree. Please confirm price and availability. '+location.origin+path+'?catalogue=1')} target="_blank" rel="noreferrer">Ask on WhatsApp</a>
        : <Link to="/pages/contact">Contact Tarun Silks</Link>}
      <button type="button" onClick={()=>dialog.current?.close()}>Close</button>
    </dialog>
  </>;
}
