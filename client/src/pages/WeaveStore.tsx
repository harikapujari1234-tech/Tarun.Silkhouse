import { ProductCard } from '@/components/ProductCard';
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { designs, photosFor, designSlug, designPath, type Design } from '@/lib/meenaDesigns';
import { useCollectionLinks } from './CollectionGuide';
import { cached } from '@/lib/api';
import { useBoot } from '@/store';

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
      {matches.slice(0,4).map(d=><Link to={designPath(d)} key={d[0]}><img alt="" src={photosFor(d)[0].url}/>{d[1]} Meenakari · {d[2]} border</Link>)}
      <Link to={'/shop?q='+encodeURIComponent(q.trim())}>Search for “{q.trim()}” →</Link>
    </div>}
  </form>;
}

export function FabricCard({d}:{d:Design}){
  return <ProductCard p={{
    id:'tsmeena'+d[0], slug:designSlug(d), name:d[1]+' Meenakari Saree – '+d[2]+' Border',
    price:400000, mrp:600000, colours:[], soldOut:false, lowStock:null,
    fabric:'Meenakari', work:null, handloomMark:false, isNew:false,
    images:photosFor(d).map(({url,label})=>({
      url, alt:d[1]+' Meenakari — '+label, tag:'', colourId:null,
    })),
  }}/>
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
