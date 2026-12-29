import {
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  ExternalLink,
  Heart,
  Layers,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useLiveVersion } from '@/lib/live';
import { frameStyle, parseFrame, variant } from '@/lib/image';
import { useBoot } from '@/store';
import './instagram-showcase.css';

type FeedItem = {
  id: string;
  kind: 'photo' | 'reel' | 'carousel';
  url: string;
  poster: string;
  caption: string;
  link: string;
  likes: number;
};

type FeedResponse = {
  title: string;
  subtitle: string;
  buttonText: string;
  profileUrl: string;
  configured: boolean;
  items: FeedItem[];
};

const LIKED_KEY = 'ts-ig-liked';

const FALLBACK_ITEMS: FeedItem[] = [6719, 6725, 6749, 6754, 6770, 6782, 6731].map((n, idx) => ({
  id: `fallback-${n}`,
  kind: idx % 3 === 1 ? 'reel' : 'photo',
  url: `/meena/${n}.webp`,
  poster: '',
  caption: '',
  link: '',
  likes: 0,
}));

function formatCount(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

function readLiked(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(LIKED_KEY) || '[]');
    return new Set(Array.isArray(raw) ? raw.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveLiked(next: Set<string>) {
  try {
    localStorage.setItem(LIKED_KEY, JSON.stringify([...next]));
  } catch {
    /* ignore storage limits */
  }
}

export function InstagramShowcase() {
  const handle = useBoot((s) => s.boot!.store.instagram);
  const [title, setTitle] = useState('Follow us on Instagram');
  const [subtitle, setSubtitle] = useState(
    'Join our community for daily inspiration and a closer look at our creations',
  );
  const [buttonText, setButtonText] = useState('Visit Instagram');
  const [profileUrl, setProfileUrl] = useState('');
  const [items, setItems] = useState<FeedItem[]>(FALLBACK_ITEMS);
  const [configured, setConfigured] = useState(false);

  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [muted, setMuted] = useState(true);
  const [likedIds, setLikedIds] = useState<Set<string>>(() => readLiked());
  const [likeBusy, setLikeBusy] = useState<string | null>(null);

  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dragRef = useRef<{ down: boolean; x: number; left: number; moved: boolean }>({
    down: false,
    x: 0,
    left: 0,
    moved: false,
  });

  const liveVersion = useLiveVersion();

  useEffect(() => {
    let alive = true;
    api<FeedResponse>('/instagram', { cache: 'no-store' })
      .then((res) => {
        if (!alive) return;
        setTitle(res.title || 'Follow us on Instagram');
        setSubtitle(res.subtitle ?? '');
        setButtonText(res.buttonText || 'Visit Instagram');
        setProfileUrl(res.profileUrl || '');
        if (res.configured && res.items.length) {
          setConfigured(true);
          setItems(res.items);
        } else if (res.configured && !res.items.length) {
          setConfigured(true);
          setItems([]);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [liveVersion]);

  const fallbackProfile = handle
    ? `https://instagram.com/${encodeURIComponent(handle.replace(/^@/, ''))}`
    : '';
  const visitUrl = profileUrl || fallbackProfile;

  const updateArc = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;
    const cx = rect.left + rect.width / 2;
    const half = Math.max(rect.width / 2, 260);
    for (const el of cardRefs.current) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const dx = (r.left + r.width / 2 - cx) / half;
      const c = Math.max(-1.45, Math.min(1.45, dx));
      const y = c * c * 46;
      const rot = c * 7.5;
      const scale = 1 - Math.min(Math.abs(c), 1.45) * 0.04;
      el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
    }
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || !items.length) return;
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(updateArc);
    };
    // Center the ribbon on initial render so the arc looks balanced immediately.
    const center = () => {
      if (track.scrollWidth > track.clientWidth) {
        track.scrollLeft = (track.scrollWidth - track.clientWidth) / 2;
      }
      schedule();
    };
    center();
    const ro = new ResizeObserver(schedule);
    ro.observe(track);
    track.addEventListener('scroll', schedule, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      track.removeEventListener('scroll', schedule);
    };
  }, [items, updateArc]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (activeIndex !== null && !dlg.open) dlg.showModal();
    else if (activeIndex === null && dlg.open) dlg.close();
  }, [activeIndex]);

  const scrollByCards = (dir: -1 | 1) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollBy({ left: dir * Math.max(240, track.clientWidth * 0.55), behavior: 'smooth' });
  };

  const toggleLike = async (item: FeedItem) => {
    if (likeBusy === item.id) return;
    const already = likedIds.has(item.id);
    const action = already ? 'unlike' : 'like';
    const nextLiked = new Set(likedIds);
    if (already) nextLiked.delete(item.id);
    else nextLiked.add(item.id);
    setLikedIds(nextLiked);
    saveLiked(nextLiked);
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, likes: Math.max(0, x.likes + (already ? -1 : 1)) } : x)),
    );

    if (!configured || item.id.startsWith('fallback-')) return;
    setLikeBusy(item.id);
    try {
      const res = await api<{ id: string; likes: number }>(`/instagram/${encodeURIComponent(item.id)}/like`, {
        method: 'POST',
        json: { action },
      });
      setItems((prev) => prev.map((x) => (x.id === res.id ? { ...x, likes: res.likes } : x)));
    } catch {
      // Revert optimistic update if the server request failed.
      setLikedIds(likedIds);
      saveLiked(likedIds);
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, likes: Math.max(0, x.likes + (already ? 1 : -1)) } : x)),
      );
    } finally {
      setLikeBusy(null);
    }
  };

  if (!items.length && !visitUrl) return null;
  if (configured && !items.length) return null;

  const active = activeIndex !== null ? items[activeIndex] : null;
  const activeIsLiked = active ? likedIds.has(active.id) : false;
  const activeExternalUrl = active ? active.link || visitUrl : visitUrl;

  return (
    <section className="ig-showcase" aria-label={title}>
      <h2>{title}</h2>
      {subtitle && <p className="ig-subtitle">{subtitle}</p>}

      {items.length > 0 && (
        <div className="ig-arc-wrap">
          {items.length > 3 && (
            <>
              <button
                type="button"
                className="ig-arrow ig-arrow-left"
                aria-label="Scroll Instagram posts left"
                onClick={() => scrollByCards(-1)}
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                className="ig-arrow ig-arrow-right"
                aria-label="Scroll Instagram posts right"
                onClick={() => scrollByCards(1)}
              >
                <ChevronRight size={20} />
              </button>
            </>
          )}

          <div
            ref={trackRef}
            className="ig-track"
            onPointerDown={(e) => {
              if (e.pointerType === 'touch') return;
              const track = trackRef.current;
              if (!track) return;
              dragRef.current = { down: true, x: e.clientX, left: track.scrollLeft, moved: false };
            }}
            onPointerMove={(e) => {
              const d = dragRef.current;
              const track = trackRef.current;
              if (!d.down || !track) return;
              const dx = e.clientX - d.x;
              if (Math.abs(dx) > 6) {
                d.moved = true;
                track.classList.add('ig-dragging');
              }
              if (d.moved) track.scrollLeft = d.left - dx;
            }}
            onPointerUp={() => {
              dragRef.current.down = false;
              trackRef.current?.classList.remove('ig-dragging');
            }}
            onPointerLeave={() => {
              dragRef.current.down = false;
              trackRef.current?.classList.remove('ig-dragging');
            }}
          >
            {items.map((item, i) => {
              const isVideo = /\.(mp4|webm|mov)$/i.test(item.url.split('?')[0]);
              const cover = item.poster ? parseFrame(item.poster) : !isVideo ? parseFrame(item.url) : null;
              const isLiked = likedIds.has(item.id);
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    cardRefs.current[i] = el;
                  }}
                  type="button"
                  className="ig-card"
                  aria-label={item.caption || (item.kind === 'reel' ? 'Open Instagram reel' : 'Open Instagram post')}
                  onClick={() => {
                    if (dragRef.current.moved) {
                      dragRef.current.moved = false;
                      return;
                    }
                    setMuted(true);
                    setActiveIndex(i);
                  }}
                >
                  {isVideo && !cover ? (
                    <video src={item.url} muted playsInline loop preload="metadata" />
                  ) : cover ? (
                    <img
                      src={variant(cover.src, 'main')}
                      style={frameStyle(cover.frame)}
                      alt={item.caption || 'Tarun Silks on Instagram'}
                      loading="lazy"
                      draggable={false}
                    />
                  ) : null}

                  {item.kind === 'reel' && (
                    <span className="ig-badge" aria-hidden="true">
                      <Clapperboard size={15} strokeWidth={2} />
                    </span>
                  )}
                  {item.kind === 'carousel' && (
                    <span className="ig-badge" aria-hidden="true">
                      <Layers size={15} strokeWidth={2} />
                    </span>
                  )}

                  {(item.likes > 0 || isLiked) && (
                    <span className="ig-likes-pill" aria-hidden="true">
                      <Heart size={12} fill={isLiked ? '#ff4d6d' : '#fff'} color={isLiked ? '#ff4d6d' : '#fff'} />
                      {formatCount(item.likes)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {visitUrl && (
        <a className="ig-cta" href={visitUrl} target="_blank" rel="noreferrer">
          {buttonText}
        </a>
      )}

      <dialog
        ref={dialogRef}
        className="ig-modal"
        aria-label={active?.caption || 'Instagram post'}
        onCancel={() => setActiveIndex(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setActiveIndex(null);
        }}
        onKeyDown={(e) => {
          if (activeIndex === null || items.length < 2) return;
          if (e.key === 'ArrowLeft') setActiveIndex((activeIndex - 1 + items.length) % items.length);
          if (e.key === 'ArrowRight') setActiveIndex((activeIndex + 1) % items.length);
        }}
      >
        {active && (
          <div className="ig-modal-panel">
            <div className="ig-modal-media">
              <button
                type="button"
                className="ig-modal-close"
                aria-label="Close"
                onClick={() => setActiveIndex(null)}
              >
                <X size={20} />
              </button>

              {items.length > 1 && activeIndex !== null && (
                <>
                  <button
                    type="button"
                    className="ig-modal-nav ig-modal-prev"
                    aria-label="Previous post"
                    onClick={() => setActiveIndex((activeIndex - 1 + items.length) % items.length)}
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button
                    type="button"
                    className="ig-modal-nav ig-modal-next"
                    aria-label="Next post"
                    onClick={() => setActiveIndex((activeIndex + 1) % items.length)}
                  >
                    <ChevronRight size={20} />
                  </button>
                </>
              )}

              {/\.(mp4|webm|mov)$/i.test(active.url.split('?')[0]) ? (
                <>
                  <video
                    key={active.url}
                    src={active.url}
                    poster={active.poster ? variant(parseFrame(active.poster).src, 'main') : undefined}
                    autoPlay
                    loop
                    playsInline
                    muted={muted}
                    controls
                  />
                  <button
                    type="button"
                    className="ig-modal-mute"
                    aria-label={muted ? 'Unmute video' : 'Mute video'}
                    onClick={() => setMuted((m) => !m)}
                  >
                    {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                  </button>
                </>
              ) : (
                <img
                  src={variant(parseFrame(active.url).src, 'main')}
                  alt={active.caption || 'Tarun Silks on Instagram'}
                />
              )}
            </div>

            <div className="ig-modal-body">
              <div className="ig-modal-actions">
                <button
                  type="button"
                  className="ig-like-btn"
                  aria-pressed={activeIsLiked}
                  onClick={() => void toggleLike(active)}
                >
                  <Heart size={16} fill={activeIsLiked ? '#d62839' : 'none'} color={activeIsLiked ? '#d62839' : 'currentColor'} />
                  <span>{formatCount(active.likes)}</span>
                  <span>{activeIsLiked ? 'Liked' : 'Like'}</span>
                </button>

                {activeExternalUrl && (
                  <a className="ig-modal-link" href={activeExternalUrl} target="_blank" rel="noreferrer">
                    View on Instagram <ExternalLink size={14} />
                  </a>
                )}
              </div>
              {active.caption && <p className="ig-modal-caption">{active.caption}</p>}
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
