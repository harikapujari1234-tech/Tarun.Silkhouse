import { useEffect, useState, lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { get, post, put, clearCache } from '@/lib/api';
import { useUI } from '@/store';
import { PageHead } from './kit';
import { variant, parseFrame } from '@/lib/image';
import { QRCodeSVG } from 'qrcode.react';
import Barcode from 'react-barcode';
import './inventory.css';
const Importer = lazy(() => import('./Importer'));
type Row = {
  id: string;
  name: string;
  slug: string;
  fabric: string;
  price: number;
  mrp: number;
  isActive: boolean;
  trashed: boolean;
  collections: string[];
  colours: { id: string; name: string; stock: number }[];
  image: string | null;
};
export type Collection = { id: string; title: string; isRuleBased: boolean };
const snap = (r: Row) => ({
  id: r.id,
  price: r.price,
  mrp: r.mrp,
  stock: Object.fromEntries(r.colours.map((c) => [c.id, c.stock])),
});
type Stock = ReturnType<typeof snap>;
const money = (x: number) => '₹' + x.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const stock = (r: Row) => r.colours.reduce((n, c) => n + c.stock, 0);
export default function Inventory() {
  const [rows, R] = useState<Row[]>([]),
    [cols, C] = useState<Collection[]>([]),
    [q, Q] = useState(''),
    [filter, F] = useState('All'),
    [source, S] = useState(''),
    [target, T] = useState('');
  const [ids, I] = useState<string[]>([]),
    [draft, D] = useState<Record<string, Stock>>({}),
    [error, E] = useState(''),
    [busy, B] = useState(false),
    [mode, M] = useState(''),
    [note, N] = useState('');
  const [focus, H] = useState<Row>(),
    [logs, L] = useState<
      { at: number; email: string; note: string; changes: { before: Stock; after: Stock }[] }[]
    >([]);
  const [price, P] = useState(''),
    [mrp, A] = useState(''),
    [qty, U] = useState(''),
    [percent, V] = useState('');
  const toast = useUI((s) => s.toast);
  const [loaded, setLoaded] = useState(false);
  const [collectionError, setCollectionError] = useState(false);
  async function loadCollections() {
    try {
      const result = await get<{ items: Collection[] }>('/admin/collections?summary=1');
      C(result.items);
      setCollectionError(false);
    } catch {
      setCollectionError(true);
    }
  }
  async function load() {
    let a;
    try {
      a = await get<{ items: Row[] }>('/admin/products');
    } catch (err) {
      setLoaded(false);
      throw new Error('Products could not be loaded. ' + (err as Error).message);
    }
    R(a.items);
    setLoaded(true);
    I([]);
    D({});
    M('');
    N('');
    P('');
    A('');
    U('');
    V('');
    clearCache();
  }
  async function run(fn: () => Promise<unknown>) {
    if (busy) return;
    B(true);
    E('');
    try {
      await fn();
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    void loadCollections();
    void run(load);
  }, []);
  const list = rows.filter(
    (r) =>
      !!r.trashed === (filter === 'Trash') &&
      (!source || r.collections.includes(source)) &&
      [r.name, r.fabric, r.slug].join(' ').toLowerCase().includes(q.toLowerCase()) &&
      (filter === 'Visible'
        ? r.isActive
        : filter === 'Hidden'
          ? !r.isActive
          : filter === 'Low stock'
            ? r.colours.some((c) => c.stock <= 2)
            : filter === 'Sold out'
              ? !stock(r)
              : true),
  );
  const selected = list.filter((r) => ids.includes(r.id)),
    manual = cols.filter((c) => !c.isRuleBased);
  const changes = rows
    .filter((r) => draft[r.id])
    .map((r) => ({ before: snap(r), after: draft[r.id], name: r.name }))
    .filter((x) => JSON.stringify(x.before) !== JSON.stringify(x.after));
  useEffect(() => {
    if (!changes.length) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    const checkLink = (event: MouseEvent) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement) || link.target || link.hasAttribute('download')) return;
      if (link.origin === location.origin && link.pathname !== location.pathname &&
          !window.confirm('Leave this page and discard unsaved inventory changes?')) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener('click', checkLink, true);
    return () => {
      document.removeEventListener('click', checkLink, true);
      window.removeEventListener('beforeunload', warn);
    };
  }, [changes.length]);
  function edit(r: Row, v: Partial<Stock>) {
    D((d) => ({ ...d, [r.id]: { ...(d[r.id] || snap(r)), ...v } }));
  }
  function stage() {
    if (!selected.length || !(price || mrp || percent || qty) || (price && percent))
      return E('Select products and enter either a price or a percentage, plus optional MRP and stock.');
    for (const r of selected) {
      const a = draft[r.id] || snap(r);
      edit(r, {
        price: price ? +price : Math.round(a.price * (100 + Number(percent))) / 100,
        mrp: mrp ? +mrp : a.mrp,
        stock: qty ? Object.fromEntries(r.colours.map((c) => [c.id, +qty])) : a.stock,
      });
    }
    E('');
    M('review');
    V('');
  }
  function action(action: string, items = selected) {
    if (changes.length) return E('Save or discard your edits first.');
    if (
      !items.length ||
      !confirm(
        action +
          ' · ' +
          items.length +
          ' saree(s)?' +
          (action === 'restore' ? ' Restored products will be hidden until you publish them.' : ''),
      )
    )
      return;
    void run(async () => {
      await post('/admin/inventory/action', { action, ids: items.map((r) => r.id), source, target });
      await load();
      toast('Products updated');
    });
  }
  async function excel() {
    const write = (await import('write-excel-file/browser')).default;
    const data = [
      ['Product ID', 'Colour ID', 'Saree', 'Colour', 'Price', 'MRP', 'Stock', 'Fabric', 'Collections', 'Status'],
      ...(selected.length ? selected : list).flatMap((r) =>
        r.colours.map((c) => [
          r.id,
          c.id,
          r.name,
          c.name,
          r.price,
          r.mrp,
          c.stock,
          r.fabric,
          cols
            .filter((x) => r.collections.includes(x.id))
            .map((x) => x.title)
            .join(', '),
          r.isActive ? 'Visible' : 'Hidden',
        ]),
      ),
    ];
    await write(
      data.map((row) =>
        row.map((value) => (typeof value === 'number' ? { value, type: Number } : { value, type: String })),
      ),
    ).toFile('Tarun-inventory.xlsx');
  }
  async function read(file: File) {
    if(file.size>5*1024*1024)throw Error('Choose an inventory workbook under 5 MB.');
    const { readSheet } = await import('read-excel-file/browser');
    const [head, ...lines] = await readSheet(file);
    if (head?.slice(0, 7).join('|') !== 'Product ID|Colour ID|Saree|Colour|Price|MRP|Stock' || !lines.length)
      throw Error('Use a workbook exported from Products.');
    const next: Record<string, Stock> = {},
      seen = new Set();
    for (const [id, c, , , p, m, n] of lines) {
      const r = rows.find((r) => r.id === id && !r.trashed);
      if (
        !r ||
        typeof c !== 'string' ||
        seen.has(c) ||
        !r.colours.some((v) => v.id === c) ||
        typeof p !== 'number' ||
        typeof m !== 'number' ||
        typeof n !== 'number' ||
        (next[r.id] && (next[r.id].price !== p || next[r.id].mrp !== m))
      )
        throw Error('Check IDs, numeric values and matching variant prices for ' + id);
      seen.add(c);
      const a = next[r.id] ?? snap(r);
      next[r.id] = { ...a, price: p, mrp: m, stock: { ...a.stock, [c]: n } };
    }
    D(next);
    M('review');toast('Spreadsheet loaded. Review price, MRP and stock changes before saving.');
  }
  function move(i: number, d: number) {
    const a = [...list];
    [a[i], a[i + d]] = [a[i + d], a[i]];
    void run(async () => {
      await post('/admin/products/reorder', { ids: a.map((r) => r.id) });
      await load();
    });
  }
  if (!loaded) return (
    <div className="inventory">
      <PageHead title="Products" sub={error ? 'Inventory unavailable' : 'Loading inventory…'} />
      {error && <div role="alert">
        <p className="mb-3 text-danger">{error}</p>
        <button className="btn-primary" disabled={busy} onClick={() => void run(load)}>Retry products</button>
      </div>}
    </div>
  );
  return (
    <div className="inventory">
      <PageHead
        title="Products"
        sub={
          list.length +
          ' sarees · ' +
          list.reduce((s, r) => s + stock(r), 0) +
          ' pieces · ' +
          money(list.reduce((s, r) => s + r.price * stock(r), 0)) +
          ' at selling price'
        }
        actions={
          <Link className="btn-primary px-5" to="/admin/products/new">
            + Add saree
          </Link>
        }
      />
      {collectionError && <div role="alert" className="mb-3">
        Collection filters unavailable. <button className="btn-ghost" onClick={() => void loadCollections()}>Retry collections</button>
      </div>}
      <fieldset disabled={busy}>
        <div className="tools">
          <input
            type="search"
            placeholder="Search name or fabric"
            value={q}
            onChange={(e) => {
              Q(e.target.value);
              I([]);
            }}
          />
          <select
            aria-label="Collection"
            value={source}
            onChange={(e) => {
              S(e.target.value);
              I([]);
            }}
          >
            <option value="">All collections</option>
            {manual.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          {['All', 'Visible', 'Hidden', 'Low stock', 'Sold out', 'Trash'].map((f) => (
            <button
              key={f}
              aria-pressed={filter === f}
              onClick={() => {
                F(f);
                I([]);
              }}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="tools">
          <button onClick={() => void run(excel)}>Export Excel</button>
          <label>
            Import Excel
            <input
              hidden
              type="file"
              disabled={!!changes.length}
              accept=".xlsx"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void run(() => read(f));
                e.target.value = '';
              }}
            />
          </label>
          <button disabled={!!changes.length} onClick={() => M(mode === 'zip' ? '' : 'zip')}>
            Upload ZIP
          </button>
          <button
            onClick={() =>
              void run(async () => {
                L(await get('/admin/inventory/log'));
                M(mode === 'log' ? '' : 'log');
              })
            }
          >
            History
          </button>
          <button
            disabled={!!changes.length}
            onClick={() => {
              if (confirm('Undo your last saved table price and stock changes?'))
                void run(async () => {
                  await post('/admin/inventory/undo');
                  await load();
                });
            }}
          >
            Undo last save
          </button>
        </div>
        {mode === 'zip' && (
          <Suspense fallback="Opening…">
            <Importer cols={manual} reload={load} />
          </Suspense>
        )}
        {mode === 'log' && (
          <div className="card p-4">
            {!logs.length && 'No saved changes yet.'}
            {logs.map((l) => (
              <details key={l.at}>
                <summary>
                  {new Date(l.at).toLocaleString()} · {l.email} · {l.changes.length} changes · {l.note}
                </summary>
                {l.changes.map(({ before: a, after: b }) => (
                  <p key={a.id}>
                    {rows.find((r) => r.id === a.id)?.name} · {a.price} → {b.price} · MRP {a.mrp} → {b.mrp} · stock{' '}
                    {Object.values(a.stock).join('/')} → {Object.values(b.stock).join('/')}
                  </p>
                ))}
              </details>
            ))}
          </div>
        )}
        {selected.length > 0 && (
          <div className="card mb-3 p-3">
            <div className="tools">
              <strong>{selected.length} selected</strong>
              {filter === 'Trash' ? (
                <button onClick={() => action('restore')}>Restore hidden</button>
              ) : (
                <>
                  {['Price ₹', 'MRP ₹', 'Change %', 'Stock per colour'].map((v, i) => (
                    <input
                      key={v}
                      type="number"
                      placeholder={v}
                      value={[price, mrp, percent, qty][i]}
                      onChange={(e) => [P, A, V, U][i](e.target.value)}
                    />
                  ))}
                  <button
                    onClick={() =>
                      void run(async () => {
                        if (selected.length > 30 || selected.some((r) => !r.isActive || !stock(r)))
                          throw Error('Select up to 30 available products.');
                        const url = new URL('/selection', location.origin);
                        for (const r of selected) {
                          const options = r.colours.filter((c) => c.stock);
                          const choice =
                            options.length === 1
                              ? options[0]
                              : options[
                                  Number(
                                    prompt(
                                      'Choose ' +
                                        r.name +
                                        ' · ' +
                                        options.map((v, i) => i + 1 + ' ' + v.name).join(', '),
                                    ),
                                  ) - 1
                                ];
                          if (!choice) return;
                          url.searchParams.append('item', r.slug + ':' + choice.id);
                        }
                        await navigator.clipboard.writeText(url.href);
                        toast('Order link copied · share with the customer for checkout');
                      })
                    }
                  >
                    Copy WhatsApp order link
                  </button>
                  <button onClick={stage}>Preview changes</button>
                  {['show', 'hide', 'trash'].map((v) => (
                    <button key={v} onClick={() => action(v)}>
                      {v}
                    </button>
                  ))}
                  <select value={target} onChange={(e) => T(e.target.value)}>
                    <option value="">Destination</option>
                    {manual.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                  <button disabled={!target} onClick={() => action('add')}>
                    Add to collection
                  </button>
                  <button disabled={!source || !target || source === target} onClick={() => action('move')}>
                    Move from selected collection
                  </button>
                  {['Allow COD', 'Prepaid only'].map((label, i) => (
                    <button
                      key={label}
                      onClick={() =>
                        void run(async () => {
                          const { cod } = await get<{ cod: { excluded: string[] } }>('/admin/settings');
                          await put('/admin/settings/cod', {
                            ...cod,
                            excluded: i
                              ? [...new Set([...cod.excluded, ...ids])]
                              : cod.excluded.filter((id) => !ids.includes(id)),
                          });
                          toast('Payment eligibility saved');
                        })
                      }
                    >
                      {label}
                    </button>
                  ))}
                </>
              )}
            </div>
          </div>
        )}
        {changes.length > 0 && (
          <div className="card sticky top-14 z-20 mb-3 bg-paper p-3 md:top-0">
            <div className="tools">
              <strong>{changes.length} edited</strong>
              <button
                onClick={() => {
                  D({});
                  M('');
                }}
              >
                Discard
              </button>
              <button aria-pressed="true" onClick={() => M(mode === 'review' ? '' : 'review')}>
                Review
              </button>
            </div>
            {mode === 'review' && (
              <>
                <div className="max-h-44 overflow-auto">
                  {changes.map(({ before: a, after: b, name }) => (
                    <p className="border-b py-2" key={a.id}>
                      {name} · ₹{a.price} → ₹{b.price} · MRP {a.mrp} → {b.mrp} · stock{' '}
                      {Object.values(a.stock).join('/')} → {Object.values(b.stock).join('/')}
                    </p>
                  ))}
                </div>
                <div className="tools">
                  <input
                    placeholder="Reason, e.g. showroom sale"
                    value={note}
                    onChange={(e) => N(e.target.value)}
                  />
                  <button
                    aria-pressed="true"
                    onClick={() =>
                      void run(async () => {
                        if (
                          changes.some(
                            ({ after: a }) =>
                              a.price <= 0 ||
                              a.mrp < a.price ||
                              Object.values(a.stock).some((x) => !Number.isInteger(x) || x < 0),
                          )
                        )
                          throw Error('Check prices, MRP and stock.');
                        await post('/admin/inventory/save', { changes, note });
                        await load();
                        toast('Inventory saved');
                      })
                    }
                  >
                    Save changes
                  </button>
                </div>
              </>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="mb-3 text-danger">
            {error}
          </p>
        )}
        {busy && <p role="status">Working…</p>}
        <div className="card overflow-hidden">
          <label className="block p-3">
            <input
              type="checkbox"
              checked={!!list.length && selected.length === list.length}
              onChange={(e) => I(e.target.checked ? list.map((r) => r.id) : [])}
            />{' '}
            Select all {list.length} results
          </label>
          {list.map((r, i) => {
            const a = draft[r.id] || snap(r);
            return (
              <article key={r.id}>
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    aria-label={r.name}
                    checked={ids.includes(r.id)}
                    onChange={(e) => I(e.target.checked ? [...ids, r.id] : ids.filter((v) => v !== r.id))}
                  />
                  <button onClick={() => H(r)}>
                    {r.image && (
                      <img
                        loading="lazy"
                        width="62"
                        height="80"
                        className="h-20 w-16 rounded-lg object-cover"
                        src={variant(parseFrame(r.image).src, 'thumb')}
                        alt={r.name}
                      />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <Link className="font-medium hover:underline" to={'/admin/products/' + r.id}>
                      {r.name}
                    </Link>
                    <p className="text-xs text-muted">
                      {r.fabric} · {r.isActive ? 'Visible' : 'Hidden'}
                    </p>
                  </div>
                </div>
                {filter === 'Trash' ? (
                  <button onClick={() => action('restore', [r])}>Restore hidden</button>
                ) : (
                  <>
                    <div className="flex gap-2">
                      <label>
                        Price ₹
                        <input
                          type="number"
                          value={a.price || ''}
                          onChange={(e) => edit(r, { price: +e.target.value })}
                        />
                      </label>
                      <label>
                        MRP ₹
                        <input
                          type="number"
                          value={a.mrp || ''}
                          onChange={(e) => edit(r, { mrp: +e.target.value })}
                        />
                      </label>
                      <small className="self-end pb-3 text-green-800">
                        {a.mrp > a.price && a.price > 0 ? Math.round(100 - (a.price * 100) / a.mrp) + '%' : ''}
                      </small>
                    </div>
                    <div>
                      {r.colours.map((c) => (
                        <div key={c.id}>
                          {c.name}
                          <div className="flex items-center">
                            <button
                              aria-label="Decrease stock"
                              disabled={!a.stock[c.id]}
                              onClick={() => edit(r, { stock: { ...a.stock, [c.id]: a.stock[c.id] - 1 } })}
                            >
                              −
                            </button>
                            <input
                              aria-label={c.name + ' stock'}
                              type="number"
                              value={a.stock[c.id]}
                              onChange={(e) => edit(r, { stock: { ...a.stock, [c.id]: +e.target.value } })}
                            />
                            <button
                              aria-label="Increase stock"
                              onClick={() => edit(r, { stock: { ...a.stock, [c.id]: a.stock[c.id] + 1 } })}
                            >
                              +
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2 text-maroon">
                      <Link to={'/admin/products/' + r.id}>Edit</Link>
                      <button onClick={() => H(r)}>Preview</button>
                      <button onClick={() => action('trash', [r])}>Trash</button>
                      {!q && !source && filter === 'All' && !changes.length && (
                        <>
                          <button disabled={!i} onClick={() => move(i, -1)}>
                            ↑
                          </button>
                          <button disabled={i === list.length - 1} onClick={() => move(i, 1)}>
                            ↓
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      </fieldset>
      {focus && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onClose={() => H(undefined)}
          className="m-auto max-h-[90vh] w-[min(420px,95vw)] rounded-2xl bg-paper p-6 text-ink backdrop:bg-black/50"
        >
          <button className="chip float-right" onClick={() => H(undefined)}>
            Close
          </button>
          <h2 className="mb-4 font-serif text-2xl">{focus.name}</h2>
          {focus.image && <img className="max-h-80 w-full object-contain" src={focus.image} alt={focus.name} />}
          <p className="my-3">
            {money(focus.price)} · {stock(focus)} pieces
          </p>
          <QRCodeSVG size={100} value={location.origin + '/products/' + focus.slug} />
          <div className="overflow-auto">
            <Barcode value={focus.id} width={1} height={42} />
          </div>
          {focus.isActive && (
            <div className="tools">
              <a href={'/products/' + focus.slug} target="_blank" rel="noreferrer">
                View store
              </a>
              <a
                href={
                  'https://wa.me/?text=' +
                  encodeURIComponent(
                    focus.name + ' ' + money(focus.price) + ' ' + location.origin + '/products/' + focus.slug,
                  )
                }
                target="_blank"
                rel="noreferrer"
              >
                WhatsApp
              </a>
            </div>
          )}
        </dialog>
      )}
    </div>
  );
}
