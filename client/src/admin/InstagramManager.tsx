import {
  ArrowDown,
  ArrowUp,
  Clapperboard,
  Crop,
  ExternalLink,
  Eye,
  EyeOff,
  Heart,
  Layers,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Spinner } from '@/components/ui';
import { get, put } from '@/lib/api';
import { frameStyle, parseFrame, variant } from '@/lib/image';
import { useUI } from '@/store';
import { getAdminToken } from './token';
import { AdjustDialog, Box, Field, PageHead, uploadFiles, useReorder } from './kit';

type ItemKind = 'photo' | 'reel' | 'carousel';

type InstaItem = {
  id: string;
  kind: ItemKind;
  url: string;
  poster: string;
  caption: string;
  link: string;
  likes: number;
  enabled: boolean;
};

type InstaConfig = {
  title: string;
  subtitle: string;
  buttonText: string;
  profileUrl: string;
  items: InstaItem[];
};

const MAX_ITEMS = 30;
const DEFAULT_TITLE = 'Follow us on Instagram';
const DEFAULT_SUBTITLE = 'Join our community for daily inspiration and a closer look at our creations';
const DEFAULT_BUTTON = 'Visit Instagram';

const isVideoUrl = (url: string) => /\.(mp4|webm|mov)$/i.test(url.split('?')[0]);
const isVideoFile = (f: File) => f.type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(f.name);
const isImageFile = (f: File) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|avif|heic|heif)$/i.test(f.name);

const makeId = () => `ig-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

async function uploadVideo(file: File, onProgress: (pct: number) => void) {
  const token = await getAdminToken();
  return new Promise<{ url: string; bytes: number; name: string }>((resolve, reject) => {
    const fd = new FormData();
    fd.append('file', file);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/admin/media/video');
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (ev) => ev.lengthComputable && onProgress(Math.round((ev.loaded / ev.total) * 100));
    xhr.onload = () => {
      let data;
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        return reject(new Error('Upload rejected by host'));
      }
      if (xhr.status >= 400) reject(new Error(data?.error?.message ?? 'Video upload failed'));
      else resolve(data.file);
    };
    xhr.onerror = () => reject(new Error('Video upload failed — check your connection'));
    xhr.send(fd);
  });
}

function CardPreview({ item }: { item: InstaItem }) {
  const video = isVideoUrl(item.url);
  const cover = item.poster ? parseFrame(item.poster) : !video ? parseFrame(item.url) : null;
  return (
    <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-blush">
      {video && !cover ? (
        <video src={item.url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
      ) : cover ? (
        <img
          src={variant(cover.src, 'thumb')}
          style={frameStyle(cover.frame)}
          alt={item.caption || 'Instagram post'}
          className="h-full w-full object-cover"
        />
      ) : null}
      {item.kind === 'reel' && (
        <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-md bg-ink/60 text-white">
          <Clapperboard size={13} />
        </span>
      )}
      {item.kind === 'carousel' && (
        <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-md bg-ink/60 text-white">
          <Layers size={13} />
        </span>
      )}
    </div>
  );
}

export default function InstagramManager() {
  const toast = useUI((s) => s.toast);
  const fileInput = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [subtitle, setSubtitle] = useState(DEFAULT_SUBTITLE);
  const [buttonText, setButtonText] = useState(DEFAULT_BUTTON);
  const [profileUrl, setProfileUrl] = useState('');
  const [items, setItems] = useState<InstaItem[]>([]);
  const [savedSnapshot, setSavedSnapshot] = useState('');

  const [adjusting, setAdjusting] = useState<{ id: string; field: 'url' | 'poster'; url: string } | null>(null);
  const [coverUploadingId, setCoverUploadingId] = useState<string | null>(null);

  const snap = (t: string, sub: string, btn: string, url: string, list: InstaItem[]) =>
    JSON.stringify({
      title: t.trim(),
      subtitle: sub.trim(),
      buttonText: btn.trim(),
      profileUrl: url.trim(),
      items: list,
    });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    get<InstaConfig>('/admin/instagram')
      .then((cfg) => {
        if (!active) return;
        const t = cfg.title || DEFAULT_TITLE;
        const sub = cfg.subtitle ?? DEFAULT_SUBTITLE;
        const btn = cfg.buttonText || DEFAULT_BUTTON;
        const url = cfg.profileUrl ?? '';
        const list = Array.isArray(cfg.items) ? cfg.items : [];
        setTitle(t);
        setSubtitle(sub);
        setButtonText(btn);
        setProfileUrl(url);
        setItems(list);
        setSavedSnapshot(snap(t, sub, btn, url, list));
      })
      .catch((e) => {
        if (active) setError((e as Error).message || 'Could not load Instagram settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const { bind, move, Grip } = useReorder(items, setItems);
  const dirty = savedSnapshot !== '' && snap(title, subtitle, buttonText, profileUrl, items) !== savedSnapshot;

  const updateItem = (id: string, patch: Partial<InstaItem>) => {
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  };

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!files.length || uploading) return;
    const room = MAX_ITEMS - items.length;
    if (room <= 0) {
      toast(`You can add up to ${MAX_ITEMS} Instagram posts.`, 'error');
      return;
    }
    const chosen = files.slice(0, room);
    const images = chosen.filter(isImageFile);
    const videos = chosen.filter(isVideoFile);
    if (!images.length && !videos.length) {
      toast('Choose JPEG, PNG, WebP, HEIC photos or MP4, WebM, MOV reels.', 'error');
      return;
    }
    setUploading(true);
    setUploadStatus('');
    const created: InstaItem[] = [];
    try {
      if (images.length) {
        setUploadStatus(`Uploading ${images.length} photo${images.length > 1 ? 's' : ''}…`);
        const uploaded = await uploadFiles(images, {
          keepOriginal: true,
          onProgress: (pct) => setUploadStatus(`Uploading photos… ${pct}%`),
        });
        for (const f of uploaded) {
          created.push({
            id: makeId(),
            kind: 'photo',
            url: f.url,
            poster: '',
            caption: '',
            link: '',
            likes: 0,
            enabled: true,
          });
        }
      }
      for (const [idx, file] of videos.entries()) {
        if (file.size > 80 * 1024 * 1024) {
          toast(`${file.name} is over 80 MB — please compress it under 15 MB.`, 'error');
          continue;
        }
        setUploadStatus(`Uploading reel ${idx + 1} of ${videos.length}…`);
        const uploaded = await uploadVideo(file, (pct) =>
          setUploadStatus(`Uploading reel ${idx + 1} of ${videos.length}… ${pct}%`),
        );
        created.push({
          id: makeId(),
          kind: 'reel',
          url: uploaded.url,
          poster: '',
          caption: '',
          link: '',
          likes: 0,
          enabled: true,
        });
      }
      if (created.length) {
        setItems((prev) => [...prev, ...created]);
        toast(`Added ${created.length} item${created.length > 1 ? 's' : ''} — click Save changes to publish`);
      }
      if (files.length > room) {
        toast(`Only added ${room} item${room > 1 ? 's' : ''} (limit is ${MAX_ITEMS}).`);
      }
    } catch (e) {
      toast((e as Error).message || 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      setUploadStatus('');
    }
  };

  const uploadCover = async (id: string, file: File) => {
    setCoverUploadingId(id);
    try {
      const [uploaded] = await uploadFiles([file], { keepOriginal: true });
      updateItem(id, { poster: uploaded.url });
      toast('Cover photo added — click Adjust to frame it perfectly');
    } catch (e) {
      toast((e as Error).message || 'Cover upload failed.', 'error');
    } finally {
      setCoverUploadingId(null);
    }
  };

  const save = async () => {
    if (saving || uploading) return;
    if (!title.trim() || !buttonText.trim()) {
      toast('Enter a heading and button label.', 'error');
      return;
    }
    if (profileUrl.trim() && !/^https:\/\//i.test(profileUrl.trim())) {
      toast('Instagram profile URL must start with https://', 'error');
      return;
    }
    const badLink = items.find((i) => i.link.trim() && !/^https:\/\//i.test(i.link.trim()));
    if (badLink) {
      toast('Each post link must start with https:// (or leave it empty).', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload: InstaConfig = {
        title: title.trim(),
        subtitle: subtitle.trim(),
        buttonText: buttonText.trim(),
        profileUrl: profileUrl.trim(),
        items: items.map((i) => ({
          ...i,
          caption: i.caption.trim(),
          link: i.link.trim(),
          likes: Math.max(0, Math.floor(Number(i.likes) || 0)),
        })),
      };
      const saved = await put<InstaConfig>('/admin/instagram', payload);
      setTitle(saved.title);
      setSubtitle(saved.subtitle);
      setButtonText(saved.buttonText);
      setProfileUrl(saved.profileUrl);
      setItems(saved.items);
      setSavedSnapshot(snap(saved.title, saved.subtitle, saved.buttonText, saved.profileUrl, saved.items));
      toast('Instagram showcase saved — live on the homepage');
    } catch (e) {
      toast((e as Error).message || 'Could not save Instagram showcase.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner />;
  if (error) {
    return (
      <div className="card p-6 text-center">
        <p role="alert" className="text-danger">
          {error}
        </p>
        <button className="btn-primary mt-4" onClick={() => setAttempt((n) => n + 1)}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div>
      <PageHead
        title="Instagram Showcase"
        sub="Upload photos and reels for the curved “Follow us on Instagram” carousel on your homepage."
        actions={
          <>
            <a href="/" target="_blank" rel="noreferrer" className="btn-ghost min-h-[42px] px-5">
              <ExternalLink size={16} /> View homepage
            </a>
            <button
              type="button"
              className="btn-primary min-h-[42px] px-5"
              disabled={!dirty || saving || uploading}
              onClick={() => void save()}
            >
              {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
            </button>
          </>
        }
      />

      {dirty && (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold bg-gold/10 px-4 py-3 text-[14px]"
        >
          <span>You have unsaved changes to your Instagram showcase.</span>
          <div className="flex gap-2">
            <button
              type="button"
              className="chip"
              disabled={saving}
              onClick={() => {
                const parsed = JSON.parse(savedSnapshot) as InstaConfig;
                setTitle(parsed.title);
                setSubtitle(parsed.subtitle);
                setButtonText(parsed.buttonText);
                setProfileUrl(parsed.profileUrl);
                setItems(parsed.items);
              }}
            >
              Discard
            </button>
            <button
              type="button"
              className="btn-primary min-h-[36px] px-4 text-[13px]"
              disabled={saving || uploading}
              onClick={() => void save()}
            >
              {saving ? 'Saving…' : 'Save now'}
            </button>
          </div>
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-3">
        <Box title="Section settings" className="space-y-4">
          <Field label="Heading">
            <input
              className="field"
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={DEFAULT_TITLE}
            />
          </Field>
          <Field label="Subtitle">
            <textarea
              className="field"
              rows={2}
              maxLength={180}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder={DEFAULT_SUBTITLE}
            />
          </Field>
          <Field label="Button label">
            <input
              className="field"
              maxLength={40}
              value={buttonText}
              onChange={(e) => setButtonText(e.target.value)}
              placeholder={DEFAULT_BUTTON}
            />
          </Field>
          <Field
            label="Instagram profile URL (optional)"
            hint="Leave empty to use the Instagram handle in Settings."
          >
            <input
              className="field"
              type="url"
              maxLength={500}
              value={profileUrl}
              onChange={(e) => setProfileUrl(e.target.value)}
              placeholder="https://www.instagram.com/tarunsilks/"
            />
          </Field>
          <div className="rounded-xl bg-blush/70 p-3.5 text-[12px] leading-relaxed text-muted">
            <p className="font-medium text-ink">About likes &amp; reels</p>
            <p className="mt-1">
              Shoppers can tap ❤️ directly on your website to like any photo or reel (saved automatically). You can also
              set the starting like count below to match your Instagram post.
            </p>
          </div>
        </Box>

        <div className="space-y-6 xl:col-span-2">
          <Box title={`Upload photos & reels (${items.length} / ${MAX_ITEMS})`}>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                if (e.dataTransfer.files.length) void handleFiles(e.dataTransfer.files);
              }}
              onClick={() => !uploading && fileInput.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !uploading) {
                  e.preventDefault();
                  fileInput.current?.click();
                }
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
                dragOver ? 'border-maroon bg-blush' : 'border-line bg-paper hover:border-ink/40'
              }`}
            >
              <Upload size={28} className="mb-2 text-maroon" />
              <p className="font-medium text-ink">
                {uploading ? uploadStatus || 'Uploading…' : 'Drag & drop photos or reels here, or click to browse'}
              </p>
              <p className="mt-1.5 text-[13px] text-muted">
                <strong>Photos:</strong> Square 1:1 (1080 × 1080 px) · JPEG, PNG, WebP or HEIC
              </p>
              <p className="text-[13px] text-muted">
                <strong>Reels / Videos:</strong> MP4, WebM or MOV (1:1 or 9:16, under 15 MB ideal · max 80 MB)
              </p>
              <input
                ref={fileInput}
                type="file"
                multiple
                hidden
                accept="image/jpeg,image/png,image/webp,image/avif,.heic,.heif,video/mp4,video/webm,video/quicktime,.mov"
                onChange={(e) => {
                  if (e.target.files?.length) void handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
          </Box>

          <Box title="Posts & reels order">
            {items.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-paper p-6 text-center text-[14px] text-muted">
                No custom posts yet. Upload photos or reels above — until then, the homepage displays sample saree
                photos inside the new curved carousel.
              </p>
            ) : (
              <ol className="space-y-4">
                {items.map((item, i) => {
                  const video = isVideoUrl(item.url);
                  return (
                    <li
                      key={item.id}
                      {...bind(i)}
                      className={`rounded-2xl border border-line bg-paper p-4 transition-opacity ${
                        item.enabled ? '' : 'opacity-65'
                      }`}
                    >
                      <div className="flex flex-wrap items-start gap-4">
                        <div className="flex flex-col items-center gap-2 pt-1">
                          <span className="cursor-grab text-muted active:cursor-grabbing" title="Drag to reorder">
                            <Grip size={18} aria-hidden="true" />
                          </span>
                          <span className="text-[12px] tabular-nums text-muted">#{i + 1}</span>
                        </div>

                        <div className="flex flex-col items-center gap-2">
                          <CardPreview item={item} />
                          <div className="flex flex-wrap justify-center gap-1">
                            {!video && (
                              <button
                                type="button"
                                className="chip px-2.5 py-1 text-[11px]"
                                onClick={() => setAdjusting({ id: item.id, field: 'url', url: item.url })}
                              >
                                <Crop size={12} /> Adjust
                              </button>
                            )}
                            {video && (
                              <>
                                <label className="chip cursor-pointer px-2.5 py-1 text-[11px]">
                                  {coverUploadingId === item.id ? 'Uploading…' : item.poster ? 'Change cover' : 'Add cover'}
                                  <input
                                    type="file"
                                    hidden
                                    accept="image/jpeg,image/png,image/webp,image/avif,.heic,.heif"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      e.target.value = '';
                                      if (f) void uploadCover(item.id, f);
                                    }}
                                  />
                                </label>
                                {item.poster && (
                                  <button
                                    type="button"
                                    className="chip px-2.5 py-1 text-[11px]"
                                    onClick={() => setAdjusting({ id: item.id, field: 'poster', url: item.poster })}
                                  >
                                    <Crop size={12} /> Adjust
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        <div className="grid min-w-[220px] flex-1 gap-3 sm:grid-cols-2">
                          <Field label="Post type">
                            <select
                              className="field"
                              value={item.kind}
                              onChange={(e) => updateItem(item.id, { kind: e.target.value as ItemKind })}
                            >
                              <option value="photo">Photo</option>
                              <option value="reel">Reel / Video</option>
                              <option value="carousel">Carousel post</option>
                            </select>
                          </Field>

                          <Field label="Likes count">
                            <div className="relative">
                              <Heart
                                size={15}
                                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-maroon"
                              />
                              <input
                                className="field pl-9"
                                type="number"
                                min={0}
                                value={item.likes}
                                onChange={(e) =>
                                  updateItem(item.id, { likes: Math.max(0, Math.floor(Number(e.target.value) || 0)) })
                                }
                              />
                            </div>
                          </Field>

                          <Field label="Caption (optional)">
                            <input
                              className="field"
                              maxLength={300}
                              value={item.caption}
                              onChange={(e) => updateItem(item.id, { caption: e.target.value })}
                              placeholder="Pure handloom silk draped effortlessly…"
                            />
                          </Field>

                          <Field label="Instagram post / reel link (optional)">
                            <input
                              className="field"
                              type="url"
                              maxLength={500}
                              value={item.link}
                              onChange={(e) => updateItem(item.id, { link: e.target.value })}
                              placeholder="https://www.instagram.com/reel/…"
                            />
                          </Field>
                        </div>

                        <div className="flex shrink-0 flex-row gap-1 sm:flex-col">
                          <button
                            type="button"
                            className="rounded-lg p-2 hover:bg-blush disabled:opacity-30"
                            disabled={i === 0}
                            aria-label="Move earlier"
                            onClick={() => move(i, i - 1)}
                          >
                            <ArrowUp size={16} />
                          </button>
                          <button
                            type="button"
                            className="rounded-lg p-2 hover:bg-blush disabled:opacity-30"
                            disabled={i === items.length - 1}
                            aria-label="Move later"
                            onClick={() => move(i, i + 1)}
                          >
                            <ArrowDown size={16} />
                          </button>
                          <button
                            type="button"
                            className="rounded-lg p-2 hover:bg-blush"
                            aria-label={item.enabled ? 'Hide post' : 'Show post'}
                            title={item.enabled ? 'Visible — click to hide' : 'Hidden — click to show'}
                            onClick={() => updateItem(item.id, { enabled: !item.enabled })}
                          >
                            {item.enabled ? <Eye size={16} /> : <EyeOff size={16} />}
                          </button>
                          <button
                            type="button"
                            className="rounded-lg p-2 text-danger hover:bg-blush"
                            aria-label="Delete post"
                            onClick={() => {
                              if (confirm('Remove this post from your Instagram showcase?')) {
                                setItems((prev) => prev.filter((x) => x.id !== item.id));
                              }
                            }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </Box>
        </div>
      </div>

      {adjusting && (
        <AdjustDialog
          url={adjusting.url}
          ratio={100}
          onClose={() => setAdjusting(null)}
          onSave={(newUrl) => {
            updateItem(adjusting.id, { [adjusting.field]: newUrl });
            setAdjusting(null);
          }}
        />
      )}
    </div>
  );
}
