import { useState, useEffect } from 'react';
import { get, put } from '@/lib/api';
import { inr } from '@/lib/format';
import { PageHead, Box } from './kit';
type Data = {
  revenue: number;
  orders: number;
  prepaid: number;
  cod: number;
  missing: number;
  expenses: number;
  cost: number;
  customers: number;
  returning: number;
  regions: [string, number][];
  collections: [string, number][];
  catalog: { name: string; sold: number; views: number; wishes: number; inCarts: number; stock: number }[];
};
export default function Reports({ owner }: { owner: boolean }) {
  const [month, M] = useState(new Date(Date.now() + 19800000).toISOString().slice(0, 7)),
    [data, D] = useState<Data>(),
    [error, E] = useState(''),
    [rank, R] = useState<'stock' | 'sold' | 'views' | 'wishes' | 'inCarts'>('sold'),
    [log, L] = useState<{ at: string; email: string; action: string }[]>(),
    [expense, X] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    D(undefined);
    E('');
    get<Data>('/admin/reports?month=' + month)
      .then((d) => {
        if (alive) {
          D(d);
          X(String(d.expenses / 100));
        }
      })
      .catch((e) => alive && E(e.message));
    return () => {
      alive = false;
    };
  }, [month, retry]);
  if (!data)
    return (
      <div>
        <PageHead title="Reports" />
        <input type="month" aria-label="Report month" className="field mb-4" value={month} onChange={(e) => { if (e.target.value) M(e.target.value); }} />
        {error ? <div role="alert"><p className="mb-3 text-danger">{error}</p>
          <button className="btn-primary" onClick={() => setRetry(n => n + 1)}>Retry report</button>
        </div> : <p role="status">Loading reports…</p>}
      </div>
    );
  const d = data,
    stats = [
      ['Order value', inr(d.revenue)],
      ['Orders', d.orders],
      ['COD', inr(d.cod)],
      ['Prepaid', inr(d.prepaid)],
      ['Customers', d.customers],
      ['Returning from earlier months', d.returning],
      ['Estimated profit', d.missing ? d.missing + ' units missing costs' : inr(d.revenue - d.cost - d.expenses)],
    ];
  async function download() {
    const write = (await import('write-excel-file/browser')).default;
    const lines = [
      ...stats,
      ['State', 'Order value ₹'],
      ...d.regions.map(([k, v]) => [k, v / 100]),
      ['Collection', 'Units'],
      ...d.collections,
      ['Saree', 'Units sold', 'Lifetime views', 'Wishlist', 'In carts', 'Available'],
      ...d.catalog.map((r) => Object.values(r)),
    ];
    await write(
      lines.map((row) =>
        row.map((value) => (typeof value === 'number' ? { value, type: Number } : { value, type: String })),
      ),
    ).toFile('Tarun-' + month + '.xlsx');
  }
  return (
    <>
      <PageHead
        title="Reports"
        actions={
          <>
            <input className="chip" type="month" value={month} onChange={(e) => M(e.target.value)} />
            <button className="btn-primary px-4" onClick={download}>
              Export Excel
            </button>
          </>
        }
      />
      <p className="mb-4 text-sm">
        India time · Confirmed order value less refunds, including uncollected COD. Estimates use current unit
        costs and entered expenses. Shared designs count in each collection.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map(([k, v]) => (
          <Box key={k} title={String(k)}>
            <strong>{v}</strong>
          </Box>
        ))}
        <Box title="Monthly expenses ₹">
          <input className="field" type="number" value={expense} onChange={(e) => X(e.target.value)} />
          <button
            className="chip"
            onClick={async () => {
              try {
                await put('/admin/reports/expenses', { month, amount: +expense });
                D({ ...d, expenses: Math.round(+expense * 100) });
              } catch (e) {
                E((e as Error).message);
              }
            }}
          >
            Save
          </button>
        </Box>
        <Box title="Sales by state">
          {d.regions.map(([k, v]) => (
            <p key={k}>
              {k} · {inr(v)}
            </p>
          ))}
        </Box>
        <Box title="Units by collection">
          {d.collections
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => (
              <p key={k}>
                {k} · {v}
              </p>
            ))}
        </Box>
      </div>
      <Box className="mt-4" title="Saree rankings">
        <select className="field" value={rank} onChange={(e) => R(e.target.value as typeof rank)}>
          <option value="sold">Units sold this month</option>
          <option value="views">Lifetime views</option>
          <option value="wishes">Current wishlists</option>
          <option value="inCarts">Current cart quantities</option>
          <option value="stock">Restock first</option>
        </select>
        {[...d.catalog]
          .sort((a, b) => (rank === 'stock' ? a.stock - b.stock : b[rank] - a[rank]))
          .slice(0, 15)
          .map((p, i) => (
            <p key={i} className="flex justify-between border-b py-2">
              {p.name}
              <strong>{p[rank]}</strong>
            </p>
          ))}
      </Box>
      {owner && <button
        className="chip mt-4"
        onClick={() =>
          get<NonNullable<typeof log>>('/admin/activity')
            .then(L)
            .catch((e) => E(e.message))
        }
      >
        Owner activity log
      </button>}
      {error}
      {log?.map((v, i) => (
        <p key={i}>
          {new Date(v.at).toLocaleString()} · {v.email} · {v.action}
        </p>
      ))}
    </>
  );
}
