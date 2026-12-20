import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { Framed } from '@/components/ui';
import { useBoot } from '@/store';
import { featuredKeys, range } from '@/lib/featured';
import './guide.css';

export const stories = [
  ['meenakari','Meenakari','in bloom','Floral vines and jewel tones meet in the folds of the pallu.','#135247','#041e1c','Festive','Pair a patterned border with a plain blouse in its deepest shade. Leave the pallu open to show the flowers.'],
  ['muhurtham-off-white-combinations','Muhurtham','in ivory','A sweep of crimson frames ivory and warm gold.','#794333','#331316','Wedding','Draw out the crimson border with a matching blouse. Add jasmine and a short gold necklace for the ceremony.'],
  ['soft-silks','Soft silks','in blue','Fine checks and a silver shimmer against sky blue.','#19425b','#071f31','Everyday','Try narrow shoulder pleats with a silver bangle and pearl studs. Let the contrasting border trace the shoulder.'],
  ['kanchipattu','Kanchipattu','in gold','Temple motifs and a broad gold border against deep magenta.','#891444','#300d21','Wedding','Keep the broad border visible with a single fold over the shoulder. A short temple necklace echoes the gold.'],
  ['uppada-pattu','Uppada Pattu','in contrast','Bright checks and contrasting borders in pink, violet, blue and green.','#246F67','#112F37','Festive','Pair a checked saree with a plain blouse in the border colour and small gold earrings.'],
  ['vintage','Vintage Kanchipattu','in violet','Tiny gold motifs catch the light across a field of violet.','#532a6b','#1c102c','Festive','Frame the small gold motifs with antique gold earrings, a low bun and a simple blouse.'],
  ['red-wedding-traditional','Wedding red','& gold','Vermilion silk, trailing vines and a procession of gold elephants.','#981825','#370710','Wedding','Drape the pallu wide to show the woven border. For a bridal look, layer a long chain over a close necklace.'],
  ['semi-silks','Semi silks','at dusk','Fine gold lines give midnight blue a quiet shimmer.','#283e70','#0c132d','Everyday','For day, try a tonal blouse and small gold studs. For evening, add a contrasting shawl or a single statement cuff.'],
] as const;

export function useCollectionLinks() {
  const boot = useBoot(s => s.boot!);
  const keys = featuredKeys(boot.collections,boot.home.find(h=>h.type==='collections')?.data.circleKeys);
  return {items:keys.flatMap(key=>{
    const c=boot.collections.find(c=>c.id===key || c.handle===key);
    const handle=c?.handle || key;
    const preset=range.find(r=>r[1]===handle);
    if(!c && (!preset||boot.collections.length)) return [];
    return [{handle,title:c?.title || preset![0],to:(c?.isEditorial?'/edits/':'/collections/')+handle,
      url:c?.image || (handle==='uppada-pattu'?'/uppada-pattu/7521.webp':preset?'/boutique/'+handle+'.webp#lx=50,8,1':''),
      story:stories.find(s=>s[0]===handle)}];
  })};
}
type Items=ReturnType<typeof useCollectionLinks>['items'];

export function CollectionMenu({close}:{close:()=>void}) {
  const {items}=useCollectionLinks();
  const [expanded,show]=useState(false);
  const root=useRef<HTMLDivElement>(null);
  const location=useLocation();
  useEffect(()=>show(false),[location]);
  useEffect(()=>{
    if(!expanded)return;
    const dismiss=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))show(false)};
    document.addEventListener('pointerdown',dismiss);
    return ()=>document.removeEventListener('pointerdown',dismiss);
  },[expanded]);
  if(!items.length)return <Link to="/shop">Collections</Link>;
  return <div ref={root} className="guide-menu" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))show(false)}}
    onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();show(false);root.current?.querySelector('button')?.focus()}}}>
    <button aria-expanded={expanded} aria-controls="silk-directory" onClick={e=>{e.stopPropagation();show(!expanded)}}>Collections <ChevronDown/></button>
    {expanded && <div id="silk-directory" onClick={()=>{show(false);close()}}>
      <div className="directory-head"><strong>Shop by collection</strong><Link to="/?section=collections">View all ↗</Link></div>
      <div className="directory-grid">{items.map(item=><Link to={item.to} key={item.to}>
        {item.url && <Framed url={item.url} ratio={118} alt="" sizes="160px"/>}
        {item.title}</Link>)}</div>
    </div>}
  </div>;
}

export function OccasionGallery({items,title}:{items:Items; title:string}) {
  const [filter,set]=useState('All');
  const groups=['All','Wedding','Festive','Everyday'].filter(g=>g==='All'||items.some(i=>i.story?.[6]===g));
  const selected=groups.includes(filter)?filter:'All';
  const matches=items.filter(i=>selected==='All'||i.story?.[6]===selected);
  return <section id="collection-guide" className="guide-section">
    <svg className="silk-wheel" aria-hidden="true" viewBox="-150 -150 300 300">{Array.from({length:32},(_,i)=><path key={i} transform={`rotate(${i*11.25})`} fill="none" stroke="currentColor" strokeWidth=".7" d="M0 0 Q-31 -80 0 -146 Q31 -80 0 0 M0 -50 Q-13 -99 0 -129 Q13 -99 0 -50 Z"/>)}</svg>
    <div className="gold-garland right-chain" aria-hidden="true">◇<br/>│<br/>❖<br/>│<br/>♢</div>
    <div className="gold-garland" aria-hidden="true">◇<br/>│<br/>❖<br/>│<br/>♢</div>
    <h2>{title}</h2><div className="guide-kicker">✦</div>
    {groups.length>1 && <div className="guide-tabs" role="group" aria-label="Browse collections by occasion">
      {groups.map(g=><button key={g} aria-pressed={g===selected} onClick={()=>set(g)}>{g}</button>)}
    </div>}
    <div className="guide-grid" data-size={matches.length}>
      {matches.map(item=><Link className="guide-tile" to={item.to} key={item.to}>
        {item.url && <Framed url={item.url} alt="" ratio={125} sizes="(max-width:650px) 48vw, 32vw"/>}
        <div><small>{item.story?.[6] || 'Collection'}</small><h3>{item.title}</h3><ArrowUpRight/></div>
      </Link>)}
    </div>
  </section>;
}

export function CollectionNotes({handle,unavailable}:{handle:string;unavailable:boolean}) {
  const {items}=useCollectionLinks();
  const story=stories.find(s=>s[0]===handle);
  const whatsapp=useBoot(s=>s.boot!.store.whatsapp).replace(/\D/g,'');
  if(!story)return null;
  const title=items.find(i=>i.handle===handle)?.title || story[1];
  const related=items.filter(i=>i.handle!==handle).sort((a,b)=>Number(b.story?.[6]===story[6])-Number(a.story?.[6]===story[6])).slice(0,3);
  return <div className="collection-notes page-x">
    <div className="guide-advice" style={{background:'linear-gradient(110deg,'+story[5]+','+story[4]+')'}}>
      <div><small>Styling notes</small><h2>Wearing <em>{story[1]}</em></h2></div>
      <div><p>{story[7]}</p>
        {unavailable && <p className="guide-status">Online listings are currently unavailable.</p>}
        {whatsapp && whatsapp!=='919999999999' ?
          <a href={'https://wa.me/'+whatsapp+'?text='+encodeURIComponent('Hello Tarun Silks, could you share the available designs and prices for '+title+'?')}>Ask about {title} ↗</a> :
          <Link to="/pages/contact">Ask about {title} ↗</Link>}
      </div>
    </div>
    {!!related.length && <><div className="guide-kicker">Continue exploring</div>
    <div className="guide-related">{related.map(i=><Link to={i.to} key={i.to}>
      {i.url && <div><Framed url={i.url} ratio={100} alt="" sizes="90px"/></div>}
      {i.title}<ArrowUpRight/></Link>)}</div></>}
  </div>;
}
