import { ArrowDown, ArrowUp, Trash2, Plus } from 'lucide-react';
import { useBoot } from '@/store';
import { defaults, detail, icons, readBenefits, type Benefit } from '@/lib/benefits';

export function BenefitEditor({data,update}:{data:Record<string,unknown>; update:(d:Record<string,unknown>)=>void}){
  const store=useBoot(s=>s.boot!);
  const {cards,seconds,enabled}=readBenefits(data);
  function patch(i:number, change:Partial<Benefit>){
    update({cards:cards.map((card,n)=>n===i?{...card,...change}:card)});
  }
  function move(i:number,to:number){
    const next=cards.slice();
    next.splice(to,0,...next.splice(i,1));
    update({cards:next});
  }
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <label><input type="checkbox" checked={enabled} onChange={e=>update({enabled:e.target.checked})}/> Show on homepage</label>
      <label>Scroll speed <select className="rounded border p-2" value={seconds} onChange={e=>update({seconds:Number(e.target.value)})}>
        <option value={65}>Slow</option><option value={44}>Standard</option><option value={30}>Fast</option>
      </select></label>
    </div>
    <p className="text-sm">Offers here are display text only. Set up any discounts separately before publishing.</p>
    {cards.map((c,i)=>{
      const Icon=icons[c.icon];
      return <fieldset key={i} className="space-y-3 rounded-xl border border-line p-4">
        <legend>Card {i+1}</legend>
        <div className="flex items-center gap-4 rounded-xl border border-[#d8ac61] bg-[#781a36] p-4 text-white">
          <Icon className="shrink-0 text-[#ffda9b]" size={30}/>
          <div className="min-w-0 break-words"><strong className="block uppercase">{c.title||'Card title'}</strong>{detail(c,store)}</div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label><input type="checkbox" checked={!c.hidden} onChange={e=>patch(i,{hidden:!e.target.checked})}/> Visible</label>
          <button disabled={!i} aria-label="Move up" onClick={()=>move(i,i-1)}><ArrowUp size={18}/></button>
          <button disabled={i===cards.length-1} aria-label="Move down" onClick={()=>move(i,i+1)}><ArrowDown size={18}/></button>
          <button aria-label="Remove card" onClick={()=>update({cards:cards.filter((_,n)=>n!==i)})}><Trash2 size={18}/></button>
        </div>
        <label className="block">Icon<select className="field" value={c.icon} onChange={e=>patch(i,{icon:e.target.value as Benefit['icon']})}>
          {Object.keys(icons).map(k=><option key={k}>{k}</option>)}
        </select></label>
        <label className="block">Title<input className="field" maxLength={60} value={c.title} onChange={e=>patch(i,{title:e.target.value})}/></label>
        <label className="block">Description<input className="field" maxLength={110} value={c.body} onChange={e=>patch(i,{body:e.target.value})}/></label>
        <label className="block">Optional link<input className="field" placeholder="/shop or https://…" value={c.link} onChange={e=>patch(i,{link:e.target.value.trim()})}/></label>
        <label className="block text-sm"><input type="checkbox" checked={!!c.codOnly} onChange={e=>patch(i,{codOnly:e.target.checked})}/> Only show when COD is enabled</label>
      </fieldset>
    })}
    <p className="text-sm">Use {'{shipping}'} for the current free shipping rule and {'{fee}'} for the COD surcharge.</p>
    <button className="btn-primary" onClick={()=>update({cards:[...cards,{title:'',body:'',icon:'Gift',link:''}]})}><Plus size={16}/> Add card</button>
    <button className="block underline" onClick={()=>{if(confirm('Replace the current cards with store defaults?'))update({cards:defaults})}}>Restore default cards</button>
  </div>
}
