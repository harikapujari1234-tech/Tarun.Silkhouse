import { Install } from '@/components/Install';
import {
  ArrowDown,
  ArrowUp,
  Award,
  BarChart3,
  Camera,
  FileText,
  Flame,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  LogOut,
  Mail,
  Megaphone,
  Package,
  Percent,
  Pin,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Star,
  Tags,
  Trash2,
  Users,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useLocation, Link, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { Wordmark } from '@/components/Ornaments';
import { Framed, Spinner } from '@/components/ui';
import { del, get, patch, post } from '@/lib/api';
import { signOut } from '@/lib/auth';
import { dateIN, inr, statusLabel } from '@/lib/format';
import { useSeo } from '@/lib/hooks';
import { useAuth, useUI } from '@/store';
import { Box, PageHead } from './kit';
import { SetupChecklist } from './Setup';

const ProductEdit = lazy(() => import('./ProductEdit'));
const Notifications = lazy(() => import('./Notifications'));
const Ops = lazy(() => import('./Ops'));

const NAV: [string, string, typeof Home][] = [
  ['/admin', 'Dashboard', BarChart3],
  ['/admin/reports', 'Reports', BarChart3],
  ['/admin/orders', 'Orders', ShoppingBag],
  ['/admin/returns', 'Returns', RotateCcw],
  ['/admin/products', 'Products', Package],
  ['/admin/collections', 'Collections', LayoutGrid],
  ['/admin/categories', 'Categories', Tags],
  ['/admin/customers', 'Customers', Users],
  ['/admin/subscribers', 'Subscribers', Mail],
  ['/admin/discounts', 'Discounts', Percent],
  ['/admin/reviews', 'Reviews', Star],
  ['/admin/homepage', 'Homepage', Home],
  ['/admin/trending', 'Most Trending', Flame],
  ['/admin/best-sellers', 'Best Sellers', Award],
  ['/admin/instagram', 'Instagram', Camera],
  ['/admin/banners', 'Banner Management', ImageIcon],
  ['/admin/announcement', 'Announcement', Megaphone],
  ['/admin/notifications', 'App notifications', Megaphone],
  ['/admin/pages', 'Pages', FileText],
  ['/admin/media', 'Media library', ImageIcon],
  ['/admin/team', 'Team', ShieldCheck],
  ['/admin/settings', 'Settings', Settings],
];

type Dash = {
  today: number;
  revenueToday: number;
  revenue30: number;
  revenueWeek: number;
  orders30: number;
  pendingShipments: number;
  lowStock: { productId: string; name: string; colour: string; stock: number }[];
  top: { productId: string | null; name: string; qty: number }[];
  recent: {
    id: string;
    number: string;
    total: number;
    status: string;
    name: string;
    city: string;
    createdAt: string;
  }[];
};

function Dashboard() {
  const [failed, setFailed] = useState(false);
  const [d, setD] = useState<Dash | null>(null);
  useEffect(() => {
    get<Dash>('/admin/dashboard').then(setD).catch(() => setFailed(true));
  }, []);
  if (failed) return <button className="btn" onClick={() => window.location.reload()}>Could not load data. Retry</button>;
  if (!d) return <Spinner />;
  const stat = (label: string, value: string, to?: string) => (
    <Link to={to ?? '#'} className="card block p-5 transition-colors hover:border-ink">
      <p className="text-[14px] text-muted">{label}</p>
      <p className="mt-1 font-serif text-[2rem] leading-tight">{value}</p>
    </Link>
  );
  return (
    <div>
      <PageHead
        title="Today at Tarun Silks"
        sub={dateIN(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })}
      />
      <SetupChecklist />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {stat("Today's orders", String(d.today), '/admin/orders')}
        {stat("Today's revenue", inr(d.revenueToday))}
        {stat('To pack & ship', String(d.pendingShipments), '/admin/orders?status=PLACED')}
        {stat('Last 7 days', inr(d.revenueWeek), '/admin/reports')}
        {stat('Last 30 days', `${inr(d.revenue30)} · ${d.orders30}`)}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Box title="Recent orders" className="lg:col-span-2">
          <ul className="divide-y divide-line">
            {d.recent.map((o) => (
              <li key={o.id}>
                <Link
                  to={`/admin/orders/${o.id}`}
                  className="flex items-center justify-between gap-4 py-3 text-[14px] hover:text-maroon"
                >
                  <span>
                    <span className="font-medium">{o.number}</span> · {o.name}, {o.city}
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="text-muted">{statusLabel[o.status]}</span>
                    {inr(o.total)}
                  </span>
                </Link>
              </li>
            ))}
            {!d.recent.length && <p className="text-muted">No orders yet.</p>}
          </ul>
        </Box>
        <div className="space-y-6">
          <Box title="Low stock">
            <ul className="space-y-2 text-[14px]">
              {d.lowStock.map((l) => (
                <li key={`${l.productId}${l.colour}`}>
                  <Link to={`/admin/products/${l.productId}`} className="flex justify-between gap-3 hover:text-maroon">
                    <span className="truncate">
                      {l.name} · {l.colour}
                    </span>
                    <span className={l.stock === 0 ? 'text-danger' : 'text-maroon'}>
                      {l.stock === 0 ? 'Sold out' : `${l.stock} left`}
                    </span>
                  </Link>
                </li>
              ))}
              {!d.lowStock.length && <p className="text-muted">Everything is well stocked.</p>}
            </ul>
          </Box>
          <Box title="Top sarees · 30 days">
            <ol className="list-decimal space-y-1 pl-5 text-[14px]">
              {d.top.map((t) => (
                <li key={t.name}>
                  {t.name} <span className="text-muted">× {t.qty}</span>
                </li>
              ))}
              {!d.top.length && <p className="text-muted">No sales yet.</p>}
            </ol>
          </Box>
        </div>
      </div>
    </div>
  );
}

const Products = lazy(() => import('./Inventory'));
const Reports = lazy(() => import('./Reports'));
export default function Admin() {
  useSeo('Admin');
  const { user, ready } = useAuth();
  const [menu, setMenu] = useState(false);
  const location = useLocation();
  useEffect(() => {
    if (!menu) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menu]);
  const [access, assign] = useState<{user: typeof user; role: string}>();
  const role = access?.user === user ? access?.role : '';
  useEffect(() => {
    let active = true;
    if (user?.isAdmin)
      get<{ role: string }>('/admin/permissions')
        .then((r) => active && assign({user, role: r.role || 'error'}))
        .catch(() => active && assign({user, role: 'error'}));
    return () => { active = false; };
  }, [user]);
  const pages =
    role === 'catalogue'
      ? ['products', 'collections', 'categories', 'media', 'trending', 'best-sellers', 'instagram']
      : ['orders', 'payments'].includes(role || '')
        ? ['orders', 'returns']
        : null;
  if (user?.isAdmin && !role) return <Spinner />;
  if (role === 'error') return <button className="btn" onClick={() => window.location.reload()}>Could not load data. Retry</button>;
  if (ready && user?.isAdmin && pages && !pages.includes(location.pathname.split('/')[2])) return <Navigate to={'/admin/' + pages[0]} replace />;
  if (!ready)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner />
      </div>
    );
  if (!user) return <Navigate to={'/signin?next=' + encodeURIComponent(location.pathname + location.search)} replace />;
  if (!user.isAdmin)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-8 text-center">
        <p className="font-serif text-3xl">This account is not an admin</p>
        <p className="mt-2 max-w-sm text-muted">
          Signed in as {user.email ?? user.phone}. Ask the owner to add this email to ADMIN_EMAILS on the server.
        </p>
        <Link to="/" className="btn-primary mt-6">
          Back to the store
        </Link>
      </div>
    );
  return (
    <div className="min-h-screen md:flex">
      <aside id="admin-menu"
        className={`fixed left-0 top-0 z-50 h-full w-64 overflow-y-auto shrink-0 border-r border-line bg-paper transition-transform md:translate-x-0 ${menu ? 'translate-x-0' : 'invisible -translate-x-full md:visible'}`}
      >
        <div className="flex h-16 items-center px-5">
          <Link to="/admin">
            <Wordmark className="scale-90 rounded bg-white" />
          </Link>
        </div>
        <nav className="space-y-0.5 px-3 pb-6" onClick={() => setMenu(false)}>
          {NAV.filter(([url]) =>
            pages ? pages.includes(url.split('/')[2]) : role === 'owner' || url !== '/admin/team',
          ).map(([to, label, Icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/admin'}
              className="flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-[14px] text-muted hover:bg-blush aria-[current=page]:bg-blush aria-[current=page]:text-ink"
            >
              <Icon size={17} strokeWidth={1.6} /> {label}
            </NavLink>
          ))}
          <div className="my-3 h-px bg-line" />
          <a
            href="/"
            target="_blank"
            className="flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-[14px] text-muted hover:bg-blush"
          >
            View store
          </a>
          <button
            onClick={() => void signOut()}
            className="flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3 text-[14px] text-muted hover:bg-blush"
          >
            <LogOut size={17} /> Sign out
          </button>
          <div className="text-center">
            <Install />
          </div>
        </nav>
      </aside>
      {menu && (
        <div className="fixed left-0 top-0 z-40 h-full w-full bg-ink/30 md:hidden" onClick={() => setMenu(false)} />
      )}
      <div className="min-w-0 flex-1 md:ml-64">
        <div className="sticky top-0 z-30 flex h-14 items-center border-b border-line bg-ivory/90 px-4 backdrop-blur md:hidden">
          <button aria-controls="admin-menu" aria-expanded={menu} onClick={() => setMenu(true)} className="chip">
            Menu
          </button>
        </div>
        <div className="mx-auto max-w-[1280px] p-4 md:p-8">
          <Suspense fallback={<Spinner />}>
            <Routes>
              <Route index element={<Dashboard />} />
              <Route path="reports" element={<Reports owner={role === 'owner'} />} />
              <Route path="products" element={<Products />} />
              <Route path="products/new" element={<ProductEdit key={location.pathname} />} />
              <Route path="products/:id" element={<ProductEdit key={location.pathname} />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="*" element={<Ops />} />
              {role !== 'owner' && <Route path="team" element={<Navigate to="/admin" replace />} />}
            </Routes>
          </Suspense>
        </div>
      </div>
    </div>
  );
}
