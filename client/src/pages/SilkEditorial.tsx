import './silk.css';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ArrowRight } from 'lucide-react';
import { Framed } from '@/components/ui';

type Cover = {title: string; to: string; url: string};

const stories = [
  ['meenakari', 'Meenakari', 'in bloom', 'A closer look at the flowers, vines and jewel tones of Meenakari.', '#571026', '#260812'],
  ['muhurtham-off-white-combinations', 'Muhurtham', 'in ivory', 'Soft ivory, rich crimson and a procession of gold along the border.', '#713325', '#331316'],
  ['soft-silks', 'Soft silks', 'in blue', 'Sky blue checks meet a deep blue border and delicate silver motifs.', '#19425b', '#071f31'],
];

export function Rosette() {
  return <svg viewBox="-110 -110 220 220" className="silk-flower" aria-hidden="true" fill="none" stroke="currentColor">
    {[36,43,76,79,99].map(r => <circle key={r} r={r} strokeWidth=".45" />)}
    {Array.from({length:24},(_,i)=><g key={i} transform={`rotate(${15*i})`} strokeWidth=".55">
      <path d="M0 0Q-8 21 0 35Q8 21 0 0M0 44Q-14 59 0 74Q14 59 0 44M0 52Q-6 60 0 69Q6 60 0 52M0 79C-12 82 -8 93 0 98C8 93 12 82 0 79Z"/>
      <path d="M0 82Q-7 88 0 95Q7 88 0 82M0 99l-2 4 2 4 2-4Z" />
      <circle cy="-39.5" r="1.25" fill="currentColor"/>
    </g>)}
  </svg>
}

export function SilkEditorial({index,items}:{index:number; items:Cover[]}) {
  const [handle,title,script,copy,light,dark] = stories[index];
  const path = '/collections/' + handle;
  const cover = items.find(item => item.to === path);
  return <Link className="silk-story" to={path} style={{background:`radial-gradient(ellipse at 67% 55%, ${light} 5%, ${dark} 98%)`}}>
    <Rosette/>
    <div className="story-type">
      <div className="loom-label">Tarun Silks</div>
      <strong>{title}<em>{script}</em></strong>
      <p>{copy}</p>
      <span>Explore collection <ArrowRight/></span>
    </div>
    <div className="story-arch">
      <Framed url={cover?.url || '/boutique/'+handle+'.webp'} alt="" priority ratio={125} sizes="(max-width: 660px) 70vw, 40vw"/>
    </div>
  </Link>;
}

export function InsideMeena() {
  return <Link to="/collections/meenakari" className="meena-panel">
    <div className="meena-still">
      <img loading="lazy" src="/meena/6778.webp" alt="Violet Meenakari pallu with gold florals" />
      <img loading="lazy" src="/meena/6719.webp" alt="Rose pink border and gold pallu" />
    </div>
    <div className="meena-intro">
      <div className="loom-label">From the collection</div>
      <h2>A closer look at <em>Meenakari</em></h2>
      <p>Follow the pattern from the body of the saree to its border and pallu. See each design unfolded in three photographs.</p>
      <span>View the collection <ArrowUpRight/></span>
    </div>
  </Link>;
}
