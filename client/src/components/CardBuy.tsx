import { Check, LoaderCircle, ShoppingCart } from 'lucide-react';
import { inr } from '@/lib/format';
import { ShoppingBag } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { waLink } from '@/lib/format';
import type { Product } from '@/lib/types';
import { useBag, useBoot } from '@/store';
import './card-buy.css';

export function CardBuy({slug,price,colourId,soldOut,detailPath}:{
  slug:string; price:number; colourId?:string|null; soldOut?:boolean; detailPath?:string
}){
  const [busy,setBusy]=useState(false);
  const button=useRef<HTMLButtonElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const inBag=useBag(s=>s.items.some(i=>i.slug===slug && (!colourId || i.colourId===colourId)));
  const add=useBag(s=>s.add);
  const nav=useNavigate();
  const phone=useBoot(s=>s.boot?.store.whatsapp?.replace(/\D/g,''));

  const path='/products/'+slug;
  const openCart=useBag(s=>s.setOpen);
  async function buy(checkout:boolean){
    if(busy || soldOut) return;
    if(checkout && detailPath){ nav(detailPath); return; }
    setBusy(true);
    try{
      const {product:p}=await api<{product:Pick<Product,'id'|'slug'|'name'|'price'|'soldOut'> & {
        colours: Pick<Product['colours'][number], 'id'|'name'|'priceDelta'|'inStock'>[];
        images: Pick<Product['images'][number], 'url'|'colourId'>[];
      }}>('/inventory/'+encodeURIComponent(slug), {cache:'no-store'});
      if(!button.current) return;
      const c=colourId?p.colours.find(x=>x.id===colourId):p.colours[0];
      // Let shoppers review variant choices and price changes before adding.
      if(!c?.inStock || p.soldOut || (!colourId && p.colours.length>1) || p.price+(c.priceDelta??0)!==price){
        nav('/products/'+p.slug+(c && colourId?'?colour='+encodeURIComponent(c.id):''));
        return;
      }
      const image=p.images.find(i=>i.colourId===c.id)??p.images[0];
      add({productId:p.id,colourId:c.id,colourName:c.name,name:p.name,slug:p.slug,image:image?.url??null,price,options:{}});
      if(checkout) nav('/checkout'); else openCart(true);
    }catch{
      dialog.current?.showModal();
    }finally{setBusy(false)}
  }
  return <>
    {detailPath ? (
      <button type="button" ref={button} className="summary-bag" data-added={inBag}
        aria-label={inBag?'View in bag':soldOut?'Sold out':'Add to Cart'}
        disabled={busy || (soldOut && !inBag)} aria-busy={busy}
        onClick={()=>inBag ? openCart(true) : buy(false)}>
        {busy ? <LoaderCircle className="animate-spin"/> : inBag ? <Check/> : <ShoppingBag/>}
      </button>
    ) : <section className="purchase-actions" aria-label="Purchase options">
    <button className="silk-cart" type="button" disabled={busy || soldOut} onClick={()=>buy(false)}>
      <ShoppingCart size={17} aria-hidden="true"/>Add to Cart
    </button>
    <button ref={button} className="silk-buy" type="button" disabled={busy || soldOut} onClick={()=>buy(true)}>
      <ShoppingBag size={17} aria-hidden="true"/>{soldOut?'Sold out':busy?'Checking…':'Buy Now'}
    </button>
    </section>}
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

export function PaymentTerms(){
  const threshold=useBoot(s=>s.boot!.shipping.freeShippingAbove);
  const cod=useBoot(s=>s.boot!.cod);
  return <aside className="payment-terms" aria-label="Payment and delivery">
    <p><strong>Prepaid</strong> Full payment • Free shipping{threshold?' from '+inr(threshold):''} • Delivery in 2–3 days</p>
    {cod.enabled && <p><strong>COD</strong> Pay {cod.advancePercent??20}% of the selling price online • Balance{cod.fee ? ' + '+inr(cod.fee)+' COD fee' : ''} on delivery • Delivery in 7–8 days</p>}
    <small>Delivery times are estimates. Only damaged or wrong sarees can be exchanged, within 48 hours of delivery. Please record your unboxing. <Link to="/pages/returns">Return policy</Link></small>
  </aside>
}
