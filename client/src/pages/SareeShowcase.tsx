import { CardBuy } from '@/components/CardBuy';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight, Expand, X, ZoomIn, ZoomOut } from 'lucide-react';
import { parseFrame, variant, frameStyle } from '@/lib/image';
import { designs, designPath, designSlug, type Design } from '@/lib/meenaDesigns';
import { inr, waLink } from '@/lib/format';
import { useBoot } from '@/store';
import { Rosette } from './SilkEditorial';
import './showcase.css';

type Photo = {url:string; alt:string; tag?:string};
function caption(im:Photo,i:number) {
  const match = im.url.match(/^\/meena\/(\d+)\.webp/);
  if(match) return ['Full saree','Pallu','Unfolded detail'][(Number(match[1])-6717)%3];
  return im.tag==='MODEL'?'Draped view':im.tag==='DETAIL'?'Weave detail':im.tag==='FLATLAY'?'Flat lay':'View '+(i+1);
}

function Viewer({photos,start,close}:{photos:Photo[];start:number;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [index,setIndex]=useState(start);
  const [zoom,setZoom]=useState(false);
  const touch=useRef([0,0]);
  const current=photos[index];
  const move=(by:number)=>{setZoom(false);setIndex(i=>(i+by+photos.length)%photos.length)};
  useEffect(()=>{
    const el=dialog.current!;
    const overflow=document.documentElement.style.overflow;
    el.showModal();
    document.documentElement.style.overflow='hidden';
    return ()=>{el.close();document.documentElement.style.overflow=overflow};
  },[]);
  return <dialog className="textile-viewer" ref={dialog} aria-label="Saree photo viewer"
    onCancel={close} onKeyDown={e=>{if(e.key==='ArrowLeft')move(-1);if(e.key==='ArrowRight')move(1)}}>
    <header><span aria-live="polite">{caption(current,index)} · {index+1} / {photos.length}</span>
      <button aria-label={zoom?'Fit photo':'Zoom in'} onClick={()=>setZoom(!zoom)}>{zoom?<ZoomOut/>:<ZoomIn/>}</button>
      <button aria-label="Close viewer" onClick={close}><X/></button>
    </header>
    <div key={index} className={'textile-pan'+(zoom?' enlarged':'')}
      onTouchStart={e=>{touch.current=[e.touches[0].clientX,e.touches[0].clientY]}}
      onTouchEnd={e=>{const dx=e.changedTouches[0].clientX-touch.current[0];if(!zoom&&Math.abs(dx)>50&&Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-touch.current[1]))move(dx<0?1:-1)}}>
      <img draggable={false} src={variant(parseFrame(current.url).src,'zoom')} alt={current.alt} onClick={()=>setZoom(!zoom)}/>
    </div>
    {photos.length>1 && <footer>
      <button aria-label="Previous photo" onClick={()=>move(-1)}><ChevronLeft/></button>
      {photos.length<=5 && photos.map((im,i)=><button key={i} aria-label={'View '+caption(im,i)} aria-pressed={index===i} onClick={()=>{setZoom(false);setIndex(i)}}><img src={variant(parseFrame(im.url).src,'thumb')} alt=""/></button>)}
      <button aria-label="Next photo" onClick={()=>move(1)}><ChevronRight/></button>
    </footer>}
  </dialog>
}

export function SareePhotos({photos}:{photos:Photo[]}){
  const [open,setOpen]=useState<number|null>(null);
  if(!photos.length)return <p>Photographs are currently unavailable.</p>;
  return <section aria-label="Product photography" className="textile-photos" data-count={photos.length}>
    {photos.map((im,i)=>{
      const {src,frame}=parseFrame(im.url);
      return <button type="button" key={i} aria-label={'Enlarge '+caption(im,i)} onClick={()=>setOpen(i)}>
        <img style={frameStyle(frame)} src={variant(src,'main')} alt={im.alt} loading={i<3?'eager':'lazy'} fetchPriority={i===0?'high':'auto'}/>
        <span><small>{String(i+1).padStart(2,'0')}</small>{caption(im,i)}<Expand/></span>
      </button>
    })}
    {open!==null && photos[open] && <Viewer photos={photos} start={open} close={()=>setOpen(null)}/>}
  </section>
}

export function SareeFacts({facts}:{facts:[string,string|null|undefined][]}){
  return <section className="textile-facts">
    <h2>Saree <em>details</em></h2>
    <dl>{facts.filter(([,value])=>value).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
  </section>
}

export function CatalogueSaree({design}:{design:Design}){
  const [first,colour,border,family,hex]=design;
  const number=designs.indexOf(design)+1;
  const related=designs.filter(d=>d!==design).sort((a,b)=>Number(b[3]===family)-Number(a[3]===family)).slice(0,4);
  const whatsapp=useBoot(s=>s.boot!.store.whatsapp).replace(/\D/g,'');
  const enquiry='Hello Tarun Silks, please confirm availability, length and blouse details for the '+colour+' Meenakari saree with '+border+' border (TS-'+first+').';
  const photos=['Full saree','Pallu','Unfolded detail'].map((label,i)=>({url:'/meena/'+(first+i)+'.webp',alt:colour+' Meenakari — '+label}));
  const next=designs[number%designs.length];
  return <article className="textile-page">
    <div className="page-x">
      <nav className="textile-nav" aria-label="Product navigation">
        <Link to="/collections/meenakari"><ChevronLeft/> Meenakari</Link>
        <span>{String(number).padStart(2,'0')} / {designs.length}</span>
        <Link to={designPath(next)}>Next saree <ChevronRight/></Link>
      </nav>
      <div className="textile-mast">
        <div><small>Tarun Silks · TS-{first}</small><h1>{colour} <em>Meenakari</em></h1></div>
        <div><small>Catalogue price</small><strong>{inr(400000)}</strong></div>
      </div>
      <SareePhotos photos={photos}/>
      <div className="textile-info">
        <section className="textile-intro">
          <Rosette/>
          <small>Colour &amp; contrast</small>
          <h2><i style={{background:hex}}/>{colour} <em>&amp; {border}</em></h2>
          <p>The {border.toLowerCase()} border frames a {colour.toLowerCase()} body. Open the pallu and unfolded views above to compare the motifs and the finish.</p>
          <CardBuy slug={designSlug(design)} price={400000}/>
          <p>Buy Now checks today’s price and availability before checkout.</p>
          {whatsapp && whatsapp!=='919999999999' ? <a href={waLink(whatsapp,enquiry)}>Enquire on WhatsApp <ArrowUpRight/></a> : <Link to="/pages/contact">Contact Tarun Silks <ArrowUpRight/></Link>}
        </section>
        <div>
          <SareeFacts facts={[[ 'Collection','Meenakari'],['Design reference','TS-'+first],['Body colour',colour],['Border',border],['Length','Confirm with store'],['Blouse piece','Confirm with store']]}/>
          <details><summary>Care &amp; storage</summary><p>Store away from direct sunlight. Confirm the fabric and cleaning instructions with the store before washing.</p></details>
          <details><summary>Delivery &amp; returns</summary><p><Link to="/pages/shipping">Shipping policy ↗</Link> · <Link to="/pages/returns">Returns policy ↗</Link></p></details>
        </div>
      </div>
      <section className="textile-more"><small>From the same collection</small><h2>More in <em>Meenakari</em></h2>
        <div>{related.map(d=><Link key={d[0]} to={designPath(d)}><img loading="lazy" src={'/meena/'+d[0]+'.webp'} alt={d[1]+' saree'} width="1080" height="1440"/>{d[1]}<span>{d[2]} border</span></Link>)}</div>
      </section>
    </div>
  </article>;
}
