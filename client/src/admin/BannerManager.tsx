import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { get, put } from '@/lib/api';
import { BannerArt, blankBanner, type Banner } from '@/components/CampaignSlider';
import { Box, PageHead, Field, Toggle, UploadButton } from './kit';
import { useUI } from '@/store';
type Collection = { title: string; handle: string; isEditorial: boolean };
type Coupon = {
  code: string;
  isActive: boolean;
  expiresAt: string | null;
  usageLimit: number | null;
  usedCount: number;
};
const eligible = (c: Coupon) =>
  c.isActive &&
  (!c.expiresAt || Date.parse(c.expiresAt) > Date.now()) &&
  (c.usageLimit === null || c.usedCount < c.usageLimit);
const ist = (iso: string) => (iso ? new Date(Date.parse(iso) + 19800000).toISOString().slice(0, 16) : '');
export default function BannerManager() {
  const [items, set] = useState<Banner[]>([]),
    [b, edit] = useState<Banner | null>(null),
    [busy, lock] = useState(true),
    [error, fail] = useState(''),
    [mobile, phone] = useState(false);
  const [cols, collections] = useState<Collection[]>([]),
    [codes, coupons] = useState<Coupon[]>([]);
  const toast = useUI((s) => s.toast);
  const load = async () => {
    lock(true);
    fail('');
    try {
      const [a, c, d] = await Promise.all([
        get<{ items: Banner[] }>('/admin/banners'),
        get<{ items: Collection[] }>('/admin/collections'),
        get<{ items: Coupon[] }>('/admin/coupons'),
      ]);
      set(a.items);
      collections(c.items);
      coupons(d.items);
      lock(false);
    } catch (e) {
      fail((e as Error).message);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const save = async (list: Banner[]) => {
    if (busy) return;
    lock(true);
    fail('');
    try {
      await put('/admin/banners', { items: list });
      set(list);
      edit(null);
      toast('Banners saved');
      window.scrollTo(0, 0);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  };
  function move(i: number, d: number) {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    void save(next);
  }
  const update = (patch: Partial<Banner>) => edit((old) => (old ? { ...old, ...patch } : null));
  const targets = [
    ['/shop', 'All sarees'],
    ['/shop?sale=1', 'Sale'],
    ['/shop?sort=new', 'New arrivals'],
    ...cols.map((c) => [(c.isEditorial ? '/edits/' : '/collections/') + c.handle, c.title]),
  ];
  if (!b)
    return (
      <>
        <PageHead
          title="Banner Management"
          sub="Active banners rotate every five seconds. When none are live, the Homepage banner is shown."
          actions={
            <button
              className="btn-primary"
              disabled={busy}
              onClick={() => {
                edit(blankBanner());
                phone(false);
              }}
            >
              Add banner
            </button>
          }
        />
        {error && (
          <p role="alert">
            {error}{' '}
            <button className="underline" onClick={load}>
              Reload
            </button>
          </p>
        )}
        {!error && !items.length && (
          <Box>{busy ? 'Loading…' : 'Add your first campaign. Save it as a draft or enable it for customers.'}</Box>
        )}
        {items.map((x, i) => (
          <Box key={x.id} className="mb-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="promo-preview w-40">
                <BannerArt b={x} />
              </div>
              <div className="min-w-0 flex-1">
                <strong className="break-words">{x.name}</strong>
                <p className="text-sm text-muted">
                  {!x.enabled
                    ? 'Draft'
                    : x.end && Date.parse(x.end) <= Date.now()
                      ? 'Ended'
                      : x.start && Date.parse(x.start) > Date.now()
                        ? 'Scheduled'
                        : x.code && !codes.some((c) => c.code === x.code && eligible(c))
                          ? 'Coupon unavailable'
                          : 'Live'}
                </p>
                <small>
                  {x.start && ist(x.start).replace('T', ' ') + ' IST'}{' '}
                  {x.end && ' until ' + ist(x.end).replace('T', ' ') + ' IST'}
                </small>
              </div>
              <fieldset disabled={busy} className="flex flex-wrap items-center gap-3">
                <button aria-label="Move earlier" disabled={!i} onClick={() => move(i, -1)}>
                  <ArrowUp />
                </button>
                <button aria-label="Move later" disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown />
                </button>
                <button
                  className="chip"
                  onClick={() => save(items.map((t) => (t.id === x.id ? { ...x, enabled: !x.enabled } : t)))}
                >
                  {x.enabled ? 'Disable' : 'Enable'}
                </button>
                <button
                  className="chip"
                  onClick={() => {
                    edit(x);
                    phone(false);
                    fail('');
                  }}
                >
                  Edit
                </button>
                <button
                  aria-label="Delete banner"
                  className="text-danger"
                  onClick={() => {
                    if (confirm('Delete ' + x.name + '?')) void save(items.filter((t) => t.id !== x.id));
                  }}
                >
                  <Trash2 size={19} />
                </button>
              </fieldset>
            </div>
          </Box>
        ))}
      </>
    );
  const input = (key: keyof Banner, label: string, max: number, required = false) => (
    <Field label={label}>
      <input
        className="field"
        maxLength={max}
        required={required}
        value={String(b[key])}
        onChange={(e) => update({ [key]: e.target.value })}
      />
    </Field>
  );
  const problem =
    b.mode === 'image' && !b.desktop
      ? 'Upload desktop artwork.'
      : b.end && b.start && b.end <= b.start
        ? 'End must be after start.'
        : !targets.some(([t]) => t === b.target)
          ? 'Choose an available destination.'
          : b.code && !codes.some((c) => eligible(c) && c.code === b.code)
            ? 'Choose an active coupon or remove the code.'
            : '';
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!problem)
          void save(items.some((x) => x.id === b.id) ? items.map((x) => (x.id === b.id ? b : x)) : [...items, b]);
      }}
    >
      <PageHead title="Edit banner" sub="Changes appear after saving. Schedule times use India Standard Time." />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Box>
          <fieldset disabled={busy} className="space-y-4">
            {input('name', 'Campaign name (admin only)', 70, true)}
            <Field label="Format">
              <select className="field" value={b.mode} onChange={(e) => update({ mode: e.target.value })}>
                <option value="custom">Custom text and photo</option>
                <option value="image">Finished artwork</option>
              </select>
            </Field>
            {(['desktop', 'mobile'] as const).map((k) => (
              <div key={k} className="flex flex-wrap items-center gap-3">
                {b[k] && <img className="h-14 w-16 rounded object-cover" src={b[k]} alt={k} />}
                <UploadButton
                  multiple={false}
                  keepOriginal
                  label={'Upload ' + k}
                  onDone={(files) => update({ [k]: files[0].url })}
                />
                {b[k] && (
                  <button type="button" className="underline" onClick={() => update({ [k]: '' })}>
                    Remove
                  </button>
                )}
              </div>
            ))}
            <p className="text-sm text-muted">
              {b.mode === 'image'
                ? 'Desktop 1920 × 1080. Mobile 1080 × 1350.'
                : 'Use a portrait with the model centred.'}{' '}
              Mobile uses the desktop image if omitted.
            </p>
            {b.mode === 'custom' ? (
              <>
                {input('kicker', 'Small heading', 38)}
                {input('headline', 'Headline', 45, true)}
                {input('offer', 'Offer text, e.g. Up to 30% off', 24)}
                {input('body', 'Description', 90)}
                {input('button', 'Button text', 26, true)}
                <div className="flex gap-5">
                  {(['bg', 'ink', 'accent'] as const).map((k, i) => (
                    <Field label={['Background', 'Text', 'Button'][i]} key={k}>
                      <input type="color" value={b[k]} onChange={(e) => update({ [k]: e.target.value })} />
                    </Field>
                  ))}
                </div>
              </>
            ) : (
              input('headline', 'Image description', 45, true)
            )}
            <Field label="Shop destination">
              <select className="field" value={b.target} onChange={(e) => update({ target: e.target.value })}>
                {targets.map(([v, t]) => (
                  <option value={v} key={v}>
                    {t}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Checkout coupon"
              hint="Manage codes in Discounts. Offer text alone does not create a discount. Banners with unavailable coupons are hidden."
            >
              <select className="field" value={b.code} onChange={(e) => update({ code: e.target.value })}>
                <option value="">No coupon</option>
                {codes.filter(eligible).map((c) => (
                  <option key={c.code}>{c.code}</option>
                ))}
                {b.code && !codes.some((c) => eligible(c) && c.code === b.code) && (
                  <option value={b.code}>{b.code} (unavailable)</option>
                )}
              </select>
            </Field>
            {(['start', 'end'] as const).map((k) => (
              <Field key={k} label={k === 'start' ? 'Start (IST, optional)' : 'End (IST, optional)'}>
                <input
                  type="datetime-local"
                  className="field"
                  value={ist(b[k])}
                  onChange={(e) =>
                    update({ [k]: e.target.value ? new Date(e.target.value + '+05:30').toISOString() : '' })
                  }
                />
              </Field>
            ))}
            <Toggle label="Enable on storefront" checked={b.enabled} onChange={(enabled) => update({ enabled })} />
          </fieldset>
        </Box>
        <Box className="xl:sticky xl:top-5">
          <div className="mb-4 flex gap-3">
            {['Desktop', 'Mobile'].map((label, i) => (
              <button
                type="button"
                className="chip"
                aria-pressed={mobile === !!i}
                key={label}
                onClick={() => phone(!!i)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className={mobile ? 'promo-preview mx-auto max-w-[300px]' : 'promo-preview'}>
            <BannerArt b={b} mobile={mobile} />
          </div>
          {(error || problem) && (
            <p role="alert" className="mt-4 text-danger">
              {problem || error}
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-4">
            <button className="btn-primary" disabled={busy || !!problem}>
              {busy ? 'Saving…' : b.enabled ? 'Save & publish' : 'Save draft'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                edit(null);
                fail('');
              }}
            >
              Cancel
            </button>
          </div>
        </Box>
      </div>
    </form>
  );
}
