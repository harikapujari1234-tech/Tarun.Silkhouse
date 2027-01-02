import { InstagramShowcase } from '@/components/InstagramShowcase';
import { ProductCard } from '@/components/ProductCard';
import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { designs, photosFor, designSlug, designPath, type Design } from '@/lib/meenaDesigns';
import { useCollectionLinks } from './CollectionGuide';
import { api, cached, get } from '@/lib/api';
import { variant } from '@/lib/image';
import { useLiveVersion } from '@/lib/live';
import type { Card } from '@/lib/types';

type SuggestHit = { slug: string; name: string; price: number; fabric: string; image: string | null };

/** Gold line on the search bar's border: one lap from the top of the page to the bottom, and back. */
function SearchTrace(){
  const svg=useRef<SVGSVGElement>(null);
  useEffect(()=>{
    const el=svg.current;
    if(!el)return;
    const lines=el.querySelectorAll('rect');
    let frame=0;
    const draw=()=>{
      frame=0;
      const room=document.documentElement.scrollHeight-window.innerHeight;
      const progress=room>0?Math.min(1,Math.max(0,window.scrollY/room)):0;
      // pathLength is 100, so an offset of 100 is the start and 0 is one full lap.
      el.style.strokeDashoffset=String(100-progress*100);
    };
    const queue=()=>{frame||=requestAnimationFrame(draw)};
    const fit=()=>{
      const {width,height}=el.getBoundingClientRect();
      lines.forEach(line=>{
        line.setAttribute('width',String(Math.max(0,width-1)));
        line.setAttribute('height',String(Math.max(0,height-1)));
        line.setAttribute('rx',String(Math.max(0,(height-1)/2)));
      });
      queue();
    };
    const size=new ResizeObserver(fit),page=new ResizeObserver(queue);
    size.observe(el);
    page.observe(document.body);
    window.addEventListener('scroll',queue,{passive:true});
    window.addEventListener('resize',queue);
    fit();
    return ()=>{
      cancelAnimationFrame(frame);
      size.disconnect();
      page.disconnect();
      window.removeEventListener('scroll',queue);
      window.removeEventListener('resize',queue);
    };
  },[]);
  return <svg ref={svg} className="search-trace" aria-hidden="true">
    {['glow','gold','shine'].map(part=><rect key={part} className={part} x=".5" y=".5" pathLength={100}/>)}
  </svg>;
}

export function StoreSearch(){
  const [q,setQ]=useState(''),[active,setActive]=useState(false);
  const [liveHits,setLiveHits]=useState<SuggestHit[]>([]);
  const nav=useNavigate();
  const {items}=useCollectionLinks();
  const term=q.trim().toLowerCase();
  const collections=items.filter(i=>i.title.toLowerCase().includes(term));
  const matches=designs.filter(d=>[d[1],d[2],d[3],'meenakari','TS-'+d[0]].join(' ').toLowerCase().includes(term));
  const close=()=>{setActive(false);setQ('');setLiveHits([])};

  useEffect(()=>{
    const raw=q.trim();
    if(!active || raw.length<2){setLiveHits([]);return;}
    let alive=true;
    const t=setTimeout(()=>{
      get<{products:SuggestHit[]}>('/search/suggest?q='+encodeURIComponent(raw))
        .then(r=>{if(alive)setLiveHits(r.products||[])})
        .catch(()=>{if(alive)setLiveHits([])});
    },180);
    return ()=>{alive=false;clearTimeout(t)};
  },[q,active]);

  const seenSlugs=new Set(liveHits.map(p=>p.slug));
  const fallbackMatches=matches.filter(d=>!seenSlugs.has(designSlug(d)));

  return <form className="store-search" role="search" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setActive(false)}}
    onKeyDown={e=>{if(e.key==='Escape')close()}}
    onSubmit={e=>{e.preventDefault();if(!term)return;
      nav(collections.find(i=>i.title.toLowerCase()===term)?.to || '/shop?q='+encodeURIComponent(q.trim()));close();}}>
    <SearchTrace/>
    <input type="search" placeholder="Search for Meenakari, Kanchipattu or a colour" aria-label="Search sarees" value={q} onChange={e=>{setQ(e.target.value);setActive(true)}} onFocus={()=>setActive(true)}/>
    <button aria-label="Search"><Search/></button>
    {active && term && <div className="store-hits" onClick={close}>
      {collections.slice(0,3).map(i=><Link to={i.to} key={i.to}>{i.title} collection ↗</Link>)}
      {liveHits.slice(0,5).map(p=><Link to={'/products/'+p.slug} key={p.slug}>{p.image && <img alt="" src={variant(p.image,'thumb')}/>}{p.name}</Link>)}
      {fallbackMatches.slice(0,Math.max(0,5-liveHits.length)).map(d=><Link to={designPath(d)} key={d[0]}><img alt="" src={photosFor(d)[0].url}/>{d[1]} Meenakari · {d[2]} border</Link>)}
      <Link to={'/shop?q='+encodeURIComponent(q.trim())}>See all results for “{q.trim()}” →</Link>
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

type ProductPage = { items: Card[]; total: number; page: number; pages: number };
type TrendingResponse = { title: string; subtitle: string; configured: boolean; items: Card[] };

const EXPLORE_PAGE_SIZE = 12;

export function ExploreSarees(){
  const [heading,setHeading]=useState('Most Trending');
  const [subtitle,setSubtitle]=useState('Handpicked favourites loved by our customers');
  const [configured,setConfigured]=useState(false);
  const [items,setItems]=useState<Card[]|null>(null);
  const [total,setTotal]=useState(0);
  const [page,setPage]=useState(1);
  const [pages,setPages]=useState(1);
  const [loadingMore,setLoadingMore]=useState(false);
  const [loadMoreError,setLoadMoreError]=useState(false);
  const [failed,setFailed]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const liveVersion=useLiveVersion();
  const prevAttempt=useRef(0);

  useEffect(()=>{
    let alive=true;
    const isLiveRefresh=liveVersion>0 && attempt===prevAttempt.current;
    prevAttempt.current=attempt;
    if(!isLiveRefresh){
      setFailed(false);
      setLoadMoreError(false);
      setItems(null);
      setPage(1);
    }
    (async()=>{
      const trend=await api<TrendingResponse>('/trending',{cache:'no-store'});
      if(!alive) return;
      setHeading(trend.title||'Most Trending');
      setSubtitle(trend.subtitle??'');
      if(trend.configured && trend.items.length){
        setConfigured(true);
        setItems(trend.items);
        setTotal(trend.items.length);
        setPage(1);
        setPages(1);
        return;
      }
      const data=await get<ProductPage>(`/products?sort=popular&page=1&limit=${EXPLORE_PAGE_SIZE}`);
      if(!alive) return;
      setConfigured(false);
      setItems(data.items);
      setTotal(data.total);
      setPage(data.page);
      setPages(data.pages);
    })().catch(()=>{
      if(alive && !isLiveRefresh) setFailed(true);
    });
    return ()=>{ alive=false; };
  },[attempt,liveVersion]);

  const loadMore=()=>{
    if(loadingMore || configured || page>=pages) return;
    const next=page+1;
    setLoadingMore(true);
    setLoadMoreError(false);
    get<ProductPage>(`/products?sort=popular&page=${next}&limit=${EXPLORE_PAGE_SIZE}`)
      .then(data=>{
        setItems(prev=>prev?[...prev,...data.items.filter(n=>!prev.some(o=>o.id===n.id))]:data.items);
        setTotal(data.total);
        setPage(data.page);
        setPages(data.pages);
      })
      .catch(()=>setLoadMoreError(true))
      .finally(()=>setLoadingMore(false));
  };

  return <section className="explore-weaves"><h2>{heading}</h2>{subtitle && <p>{subtitle}</p>}
    {failed ? (
      <>
        <p>Couldn’t load sarees right now. Please try again.</p>
        <button type="button" onClick={()=>setAttempt(a=>a+1)}>Retry</button>
      </>
    ) : !items ? (
      <p>Loading sarees…</p>
    ) : !items.length ? (
      <Link to="/shop">Browse sarees</Link>
    ) : (
      <>
        <div className="fabric-grid">{items.map(p=><ProductCard key={p.id} p={p}/>)}</div>
        {loadMoreError && <p role="alert">Couldn’t load more sarees. Please try again.</p>}
        {!configured && page<pages
          ? <button type="button" disabled={loadingMore} onClick={loadMore}>{loadingMore?'Loading…':loadMoreError?'Retry loading more':'View more sarees'}</button>
          : <Link to="/shop">View all sarees</Link>}
      </>
    )}
  </section>
}

export function Community(){
  const [reviews,set]=useState<{body:string;name:string;rating:number;slug:string}[]>([]);
  useEffect(()=>{cached<{items:typeof reviews}>('/reviews').then(r=>set(r.items.slice(0,3))).catch(()=>{})},[]);
  return <>
    <InstagramShowcase />
    <section className="weave-community">
      <h2>Real customer stories</h2>
      {!!reviews.length && <div>{reviews.map((r,i)=><Link key={i} to={'/products/'+r.slug}><b>{'★'.repeat(r.rating)}</b><p>{r.body}</p>{r.name}</Link>)}</div>}
      <Link to="/reviews">Customer reviews →</Link>
    </section>
  </>;
}
