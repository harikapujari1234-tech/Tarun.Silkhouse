import { CardBuy } from '@/components/CardBuy';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Heart, Eye, Truck, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { inr, pctOff } from '@/lib/format';
import type { Card } from '@/lib/types';
import { buzz, pluck } from '@/lib/sound';
import { useUI, useWish } from '@/store';
import { parseFrame, variant, frameStyle, srcSet } from '@/lib/image';
import { designs, designSlug } from '@/lib/meenaDesigns';

/** Fly a thumbnail from `from` into the bag icon in the header. */
export function flyToBag(from: HTMLElement | null, imgUrl: string | null) {
  const target = document.getElementById('bag-icon');
  if (!from || !target || !imgUrl) return;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const el = document.createElement('img');
  el.src = imgUrl.split('#')[0].replace(/main\.webp$/, 'thumb.webp');
  Object.assign(el.style, {
    position: 'fixed',
    left: `${a.left}px`,
    top: `${a.top}px`,
    width: `${a.width}px`,
    height: `${a.height}px`,
    objectFit: 'cover',
    borderRadius: '18px',
    zIndex: '120',
    pointerEvents: 'none',
  } as CSSStyleDeclaration);
  document.body.appendChild(el);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const anim = el.animate(
    [
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.6}px, ${dy * 0.3 - 80}px) scale(.45)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(.06)`, opacity: 0.4 },
    ],
    { duration: 900, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  );
  anim.onfinish = () => el.remove();
  buzz(20);
  pluck(784);
}

/** Heart that blooms into petals when wishlisted. */
export function WishHeart({ id, className = '' }: { id: string; className?: string }) {
  const on = useWish((s) => s.ids.includes(id));
  const toggle = useWish((s) => s.toggle);
  const toast = useUI((s) => s.toast);
  const [burst, setBurst] = useState(0);
  return (
    <button
      type="button"
      aria-label={on ? 'Remove from wishlist' : 'Add to wishlist'}
      aria-pressed={on}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const now = toggle(id);
        if (now) {
          setBurst((b) => b + 1);
          pluck(988);
          toast('Saved to your wishlist');
        }
      }}
      className={`${className.includes('absolute') ? '' : 'relative'} flex h-11 w-11 items-center justify-center rounded-full bg-ivory/85 backdrop-blur ${className}`}
    >
      <motion.span animate={on ? { scale: [1, 1.35, 1] } : { scale: 1 }} transition={{ duration: 0.5 }}>
        <Heart size={18} strokeWidth={1.6} className={on ? 'fill-maroon text-maroon' : 'text-ink'} />
      </motion.span>
      <AnimatePresence>
        {burst > 0 && (
          <motion.span key={burst} className="pointer-events-none absolute left-1/2 top-1/2" initial="a" animate="b" exit={{ opacity: 0 }}>
            {Array.from({ length: 7 }).map((_, i) => {
              const ang = (i / 7) * Math.PI * 2;
              return (
                <motion.span
                  key={i}
                  className="absolute h-2.5 w-1.5 rounded-full bg-maroon"
                  style={{ rotate: (ang * 180) / Math.PI + 90, marginLeft: -3, marginTop: -5 }}
                  variants={{ a: { x: 0, y: 0, opacity: 1, scale: 0.4 }, b: { x: Math.cos(ang) * 26, y: Math.sin(ang) * 26, opacity: 0, scale: 1 } }}
                  transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                />
              );
            })}
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

export function ProductCard({ p, priority = false, sizes }: {
  p: Card; priority?: boolean; sizes?: string;
}) {
  const [idx, setIdx] = useState(0);
  const [colour, setColour] = useState<string | null>(null);
  const start = useRef<[number, number] | null>(null);
  const imgs = colour ? [...p.images.filter(i=>i.colourId===colour), ...p.images.filter(i=>!i.colourId)] : p.images;
  const shown = imgs[idx] ?? imgs[0];
  const photo = shown && parseFrame(shown.url);
  const params = new URLSearchParams();
  if (designs.some(d=>designSlug(d)===p.slug)) params.set('catalogue','1');
  if (colour) params.set('colour',colour);
  const path = '/products/'+p.slug+(params.size?'?'+params.toString():'');
  const move = (by:number) => setIdx(i=>(i+by+imgs.length)%imgs.length);
  const dialog = useRef<HTMLDialogElement>(null);
  const saving = p.mrp-p.price;
  const off = pctOff(p.price,p.mrp);
  const name = p.name.replace(' Meenakari Saree with ', ' Meenakari Saree – ');
  const price = <div className="silk-price">
    {saving>0 && <del>{inr(p.mrp)}</del>}<strong>{inr(p.price)}</strong>
  </div>;
  return (
    <article className="fabric-card silk-rim">
      <div className="silk-photo" onTouchStart={e=>{start.current=[e.touches[0].clientX,e.touches[0].clientY]}}
        onTouchEnd={e=>{
          if(!start.current || imgs.length<2) return;
          const dx=e.changedTouches[0].clientX-start.current[0];
          const dy=e.changedTouches[0].clientY-start.current[1];
          if(Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)) move(dx<0?1:-1);
          start.current=null;
        }}>
        <Link to={path} aria-label={'View '+name}>
          {photo ? <img src={variant(photo.src,'main')} style={frameStyle(photo.frame)}
            width="1080" height="1440" srcSet={srcSet(photo.src)} sizes={sizes ?? '(max-width: 760px) 50vw, 25vw'} loading={priority?'eager':'lazy'} alt={shown.alt || name}/>
            : <span className="grid aspect-[3/4] place-items-center">View details</span>}
        </Link>
        {(p.soldOut || off>0) && <span className="silk-off">{p.soldOut?'Sold out':off+'% OFF'}</span>}
        <WishHeart id={p.id} className="absolute silk-heart"/>
        {imgs.length>1 && <div className="silk-dots">
          {imgs.map((im,i)=><button key={im.url+i} type="button" aria-label={'Show photo '+(i+1)+' of '+name}
            aria-pressed={idx===i} onClick={()=>setIdx(i)}/>)}
        </div>}
        <button type="button" className="silk-quick" aria-label={'Quick view of '+name} onClick={()=>dialog.current?.showModal()}>
          <Eye size={17}/><span>Quick view</span>
        </button>
      </div>
      <div className="silk-body">
        <div className="silk-heading">
          <Link className="silk-copy" to={path}><h3>{name}</h3></Link>
        <CardBuy detailPath={path} slug={p.slug} price={p.price} colourId={colour} soldOut={p.soldOut}/>
        </div>
        {price}
      {p.colours.length > 1 && (
        <div className="mt-2 flex items-center gap-1.5" role="group" aria-label="Colours">
          {p.colours.slice(0, 6).map((c) => (
            <button
              key={c.id}
              type="button"
              title={c.name}
              aria-label={c.name}
              aria-pressed={colour === c.id}

              onClick={() => {
                setColour(c.id);
                setIdx(0);
              }}
              className={`h-4 w-4 rounded-full border transition-transform ${colour === c.id ? 'scale-125 border-ink' : 'border-ink/15'} ${c.inStock ? '' : 'opacity-40'}`}
              style={{ background: c.hex }}
            />
          ))}
        </div>
      )}
        <div className="silk-delivery"><Truck size={18}/> Express Delivery</div>
        <div className="silk-stock">{p.soldOut?'Sold out':p.lowStock?'Only '+p.lowStock+' left':p.handloomMark?'Handloom':''}</div>
      </div>
      <dialog ref={dialog} className="silk-preview" aria-label={'Quick view of '+name}
        onClick={e=>{if(e.target===e.currentTarget) dialog.current?.close()}}
        onKeyDown={e=>{if(imgs.length>1 && ['ArrowLeft','ArrowRight'].includes(e.key)) move(e.key==='ArrowLeft'?-1:1)}}>
        <div>
          <button type="button" aria-label="Close quick view" onClick={()=>dialog.current?.close()}><X/></button>
          {photo && <img loading="lazy" src={variant(photo.src,'main')} alt={shown.alt || name}/>}
          {imgs.length>1 && <div className="silk-controls">
            <button type="button" aria-label="Previous photo" onClick={()=>move(-1)}><ChevronLeft/></button>
            <span aria-live="polite">{idx+1} / {imgs.length}</span>
            <button type="button" aria-label="Next photo" onClick={()=>move(1)}><ChevronRight/></button>
          </div>}
          <h3>{name}</h3>{price}
          <Link to={path} onClick={()=>dialog.current?.close()}>View full details</Link>
        </div>
      </dialog>

    </article>
  );
}

export function CardSkeleton() {
  return (
    <div>
      <div className="aspect-[3/4] rounded skeleton" />
      <div className="skeleton mt-3 h-4 w-1/3 rounded" />
      <div className="skeleton mt-2 h-5 w-2/3 rounded" />
    </div>
  );
}
