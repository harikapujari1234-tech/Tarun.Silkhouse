import { CardBuy } from '@/components/CardBuy';
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { designs, designSlug, designPath, type Design } from '@/lib/meenaDesigns';
import { useCollectionLinks } from './CollectionGuide';
import { cached } from '@/lib/api';
import { useBoot } from '@/store';

export function Crest(){
  return <svg className="ts-crest" viewBox="0 0 124 56" fill="none" stroke="currentColor" aria-hidden="true">
    {[1,-1].map(sign=><g key={sign} transform={sign===1?'':'translate(124) scale(-1 1)'}>
      <path strokeWidth="2" d="M57 51C5 57 6 4 37 5C52 5 55 20 45 23C35 25 34 13 42 15M57 51C54 26 28 41 30 19"/>
      {Array.from({length:10},(_,i)=><path key={i} transform={`rotate(${i*19-34} 39 26)`} d="M39 6Q29 0 39 -2Q48 0 39 6" fill="currentColor"/>)}
      <path d="M53 49C29 47 27 33 37 33Q50 33 53 49M53 45Q50 21 55 22L60 25L55 26Q53 31 57 48" fill="currentColor"/>
      <path stroke="#fff" d="M34 37q10 0 15 9M37 40l2-3m1 6 3-4m-1 6 4-3"/>
    </g>)}
    <path d="M62 4l4 10-4 7-4-7zM62 33l3 6-3 9-3-9z" fill="currentColor"/>
  </svg>
}

export function StoreSearch(){
  const [q,setQ]=useState(''),[active,setActive]=useState(false);
  const nav=useNavigate();
  const {items}=useCollectionLinks();
  const term=q.trim().toLowerCase();
  const collections=items.filter(i=>i.title.toLowerCase().includes(term));
  const matches=designs.filter(d=>[d[1],d[2],d[3],'meenakari','TS-'+d[0]].join(' ').toLowerCase().includes(term));
  const close=()=>{setActive(false);setQ('')};
  return <form className="store-search" role="search" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setActive(false)}}
    onKeyDown={e=>{if(e.key==='Escape')close()}}
    onSubmit={e=>{e.preventDefault();if(!term)return;
      nav(collections.find(i=>i.title.toLowerCase()===term)?.to || '/shop?q='+encodeURIComponent(q.trim()));close();}}>
    <input type="search" placeholder="Search for Meenakari, Kanchipattu or a colour" aria-label="Search sarees" value={q} onChange={e=>{setQ(e.target.value);setActive(true)}} onFocus={()=>setActive(true)}/>
    <button aria-label="Search"><Search/></button>
    {active && term && <div className="store-hits" onClick={close}>
      {collections.slice(0,3).map(i=><Link to={i.to} key={i.to}>{i.title} collection ↗</Link>)}
      {matches.slice(0,4).map(d=><Link to={designPath(d)} key={d[0]}><img alt="" src={'/meena/'+d[0]+'.webp'}/>{d[1]} Meenakari · {d[2]} border</Link>)}
      <Link to={'/shop?q='+encodeURIComponent(q.trim())}>Search for “{q.trim()}” →</Link>
    </div>}
  </form>;
}

export function FabricCard({d}:{d:Design}){
  const [at,go]=useState(0);
  return <article className="fabric-card silk-rim">
    <div><Link to={designPath(d)}><img loading="lazy" width="1080" height="1440" alt={d[1]+' Meenakari '+['saree','pallu','detail'][at]} src={'/meena/'+(d[0]+at)+'.webp'}/></Link>
      <button aria-label={'Previous photo of '+d[1]} onClick={()=>go((at+2)%3)}><ChevronLeft/></button>
      <button aria-label={'Next photo of '+d[1]} onClick={()=>go((at+1)%3)}><ChevronRight/></button>
    </div>
    <Link to={designPath(d)}>{d[1]} Meenakari Saree – {d[2]} Border<strong><del className="text-sm font-normal text-muted">₹6,000</del> ₹4,000</strong></Link>
    <CardBuy slug={designSlug(d)} price={400000}/>
  </article>
}

export function ExploreSarees(){
  const [count,more]=useState(12);
  return <section className="explore-weaves"><h2>Explore Our Sarees</h2><p>Meenakari · Discover the colours, borders and pallus</p>
    <div className="fabric-grid">{designs.slice(0,count).map(d=><FabricCard key={d[0]} d={d}/>)}</div>
    {count<designs.length?<button onClick={()=>more(designs.length)}>View all {designs.length} sarees</button>:<Link to="/collections/meenakari">Browse by colour</Link>}
  </section>
}

export function Community(){
  const store=useBoot(s=>s.boot!.store);
  const [reviews,set]=useState<{body:string;name:string;rating:number;slug:string}[]>([]);
  useEffect(()=>{cached<{items:typeof reviews}>('/reviews').then(r=>set(r.items.slice(0,3))).catch(()=>{})},[]);
  return <section className="weave-community">
    {store.instagram && <><h2><a href={'https://instagram.com/'+encodeURIComponent(store.instagram.replace(/^@/,''))}>Follow us on Instagram ↗</a></h2>
      <div>{[6719,6725,6749,6754,6770,6782].map(n=><Link key={n} to={designPath(designs[Math.floor((n-6717)/3)])}><img loading="lazy" src={'/meena/'+n+'.webp'} alt="Explore this saree"/></Link>)}</div></>}
    <h2>Real customer stories</h2>
    {!!reviews.length && <div>{reviews.map((r,i)=><Link key={i} to={'/products/'+r.slug}><b>{'★'.repeat(r.rating)}</b><p>{r.body}</p>{r.name}</Link>)}</div>}
    <Link to="/reviews">Customer reviews →</Link>
  </section>
}
