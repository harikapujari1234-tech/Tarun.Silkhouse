import { ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Spinner } from '@/components/ui';
import { get, put } from '@/lib/api';
import { useUI } from '@/store';
import { Box, Field, PageHead } from './kit';
import SareePicker, { type AdminProduct, type CollectionSummary } from './SareePicker';

type TrendingConfig = {
  title: string;
  subtitle: string;
  productIds: string[];
};

const MAX_TRENDING = 48;
const DEFAULT_TITLE = 'Most Trending';
const DEFAULT_SUBTITLE = 'Handpicked favourites loved by our customers';

export default function Trending() {
  const toast = useUI((s) => s.toast);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [collections, setCollections] = useState<CollectionSummary[]>([]);

  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [subtitle, setSubtitle] = useState(DEFAULT_SUBTITLE);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [savedSnapshot, setSavedSnapshot] = useState('');

  const [attempt, setAttempt] = useState(0);

  const snapshot = (t: string, sub: string, ids: string[]) =>
    JSON.stringify({ title: t.trim(), subtitle: sub.trim(), productIds: ids });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([
      get<TrendingConfig>('/admin/trending'),
      get<{ items: AdminProduct[] }>('/admin/products'),
      get<{ items: CollectionSummary[] }>('/admin/collections?summary=1'),
    ])
      .then(([cfg, prodRes, colRes]) => {
        if (!active) return;
        const t = cfg.title || DEFAULT_TITLE;
        const sub = cfg.subtitle ?? DEFAULT_SUBTITLE;
        const ids = Array.isArray(cfg.productIds) ? cfg.productIds : [];
        setTitle(t);
        setSubtitle(sub);
        setSelectedIds(ids);
        setSavedSnapshot(snapshot(t, sub, ids));
        setProducts(prodRes.items);
        setCollections(colRes.items.filter((c) => !c.isRuleBased));
      })
      .catch((e) => {
        if (active) setError((e as Error).message || 'Could not load Most Trending settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const dirty = savedSnapshot !== '' && snapshot(title, subtitle, selectedIds) !== savedSnapshot;

  const save = async () => {
    if (saving) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      toast('Enter a section title.', 'error');
      return;
    }
    setSaving(true);
    try {
      const saved = await put<TrendingConfig>('/admin/trending', {
        title: cleanTitle,
        subtitle: subtitle.trim(),
        productIds: selectedIds,
      });
      setTitle(saved.title);
      setSubtitle(saved.subtitle);
      setSelectedIds(saved.productIds);
      setSavedSnapshot(snapshot(saved.title, saved.subtitle, saved.productIds));
      toast('Most Trending saved — live on the storefront');
    } catch (e) {
      toast((e as Error).message || 'Could not save changes.', 'error');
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
        title="Most Trending"
        sub="Select and arrange the sarees featured in the Most Trending section on your homepage."
        actions={
          <>
            <a href="/" target="_blank" rel="noreferrer" className="btn-ghost min-h-[42px] px-5">
              <ExternalLink size={16} /> View homepage
            </a>
            <button
              type="button"
              className="btn-primary min-h-[42px] px-5"
              disabled={!dirty || saving}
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
          <span>You have unsaved changes to Most Trending.</span>
          <div className="flex gap-2">
            <button
              type="button"
              className="chip"
              disabled={saving}
              onClick={() => {
                const parsed = JSON.parse(savedSnapshot) as TrendingConfig;
                setTitle(parsed.title);
                setSubtitle(parsed.subtitle);
                setSelectedIds(parsed.productIds);
              }}
            >
              Discard
            </button>
            <button type="button" className="btn-primary min-h-[36px] px-4 text-[13px]" disabled={saving} onClick={() => void save()}>
              {saving ? 'Saving…' : 'Save now'}
            </button>
          </div>
        </div>
      )}

      <SareePicker
        name="Most Trending"
        max={MAX_TRENDING}
        products={products}
        collections={collections}
        selectedIds={selectedIds}
        setSelectedIds={setSelectedIds}
        emptyNote="Add sarees from the list to curate this section. Until you save at least one saree, the homepage shows popular sarees automatically."
      >
        <Box title="Section heading">
          <div className="space-y-3">
            <Field label="Title">
              <input
                className="field"
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={DEFAULT_TITLE}
              />
            </Field>
            <Field label="Subtitle (optional)">
              <input
                className="field"
                maxLength={160}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder={DEFAULT_SUBTITLE}
              />
            </Field>
          </div>
        </Box>
      </SareePicker>
    </div>
  );
}
