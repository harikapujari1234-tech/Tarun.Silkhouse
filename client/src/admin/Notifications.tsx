import { useEffect, useMemo, useState } from 'react';
import { Bell, CheckCircle2, Download, Globe, Monitor, RefreshCw, Search, Send, Smartphone, User, Users } from 'lucide-react';
import { get, post } from '@/lib/api';
import { PageHead, Box, Field } from './kit';

type Platform = 'Android' | 'iPhone or iPad' | 'Desktop';
type Target = 'all' | Platform;
type FilterKey = 'all' | Platform | 'app' | 'browser' | 'signed-in' | 'guest';

type Device = {
  email: string | null;
  platform: string;
  mode?: 'app' | 'browser' | null;
  browser?: string | null;
  at: string;
};

type Stats = {
  total: number;
  android: number;
  ios: number;
  desktop: number;
  signedIn: number;
  guest: number;
  installedApp: number;
  browserTab: number;
  unknownMode: number;
  addedLast7Days: number;
  browsers: Record<string, number>;
};

type Result = {
  title: string;
  target?: string;
  accepted: number;
  failed: number;
  expired: number;
  at: string;
};

type InstallDevice = {
  email: string | null;
  platform: string;
  browser?: string | null;
  alerts?: 'granted' | 'denied' | 'default';
  at: string;
};

type InstallStats = {
  total: number;
  android: number;
  ios: number;
  desktop: number;
  signedIn: number;
  guest: number;
  alertsGranted: number;
  alertsPending: number;
  alertsBlocked: number;
  addedLast7Days: number;
};

type Audience = {
  ready: boolean;
  devices: Device[];
  stats?: Stats;
  installStats?: InstallStats;
  installs?: InstallDevice[];
  last?: Result;
};

const outcome = (r: Result) =>
  `${r.accepted} accepted by Firebase · ${r.failed} failed · ${r.expired} expired removed`;

const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

function computeStats(devices: Device[]): Stats {
  const weekAgo = Date.now() - 7 * 86400000;
  const s: Stats = {
    total: devices.length,
    android: 0,
    ios: 0,
    desktop: 0,
    signedIn: 0,
    guest: 0,
    installedApp: 0,
    browserTab: 0,
    unknownMode: 0,
    addedLast7Days: 0,
    browsers: {},
  };
  for (const d of devices) {
    if (d.platform === 'Android') s.android++;
    else if (d.platform === 'iPhone or iPad') s.ios++;
    else s.desktop++;
    if (d.email) s.signedIn++;
    else s.guest++;
    if (d.mode === 'app') s.installedApp++;
    else if (d.mode === 'browser') s.browserTab++;
    else s.unknownMode++;
    const ts = Date.parse(d.at);
    if (Number.isFinite(ts) && ts >= weekAgo) s.addedLast7Days++;
    const br = (d.browser || '').trim() || 'Unknown';
    s.browsers[br] = (s.browsers[br] || 0) + 1;
  }
  return s;
}

function platformLabel(p: string) {
  if (p === 'iPhone or iPad') return 'iOS (iPhone / iPad)';
  return p;
}

function targetLabel(t: Target) {
  if (t === 'all') return 'all devices';
  if (t === 'iPhone or iPad') return 'iPhone / iPad (iOS)';
  return `${t} devices`;
}

function PlatformIcon({ platform, size = 15 }: { platform: string; size?: number }) {
  if (platform === 'Desktop') return <Monitor size={size} aria-hidden="true" />;
  return <Smartphone size={size} aria-hidden="true" />;
}

export default function Notifications() {
  const [data, setData] = useState<Audience>();
  const [installData, setInstallData] = useState<{ installStats: InstallStats; installs: InstallDevice[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [path, setPath] = useState('/shop');
  const [target, setTarget] = useState<Target>('all');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [query, setQuery] = useState('');
  const [failed, fail] = useState<string>('');
  const [installFailed, setInstallFailed] = useState<string>('');

  async function load() {
    setLoading(true);
    fail('');
    setInstallFailed('');
    const [instRes, notifRes] = await Promise.allSettled([
      get<{ installStats: InstallStats; installs: InstallDevice[] }>('/admin/app-installs'),
      get<Audience>('/admin/notifications'),
    ]);
    if (instRes.status === 'fulfilled') {
      setInstallData(instRes.value);
    } else {
      setInstallFailed((instRes.reason as Error)?.message || 'Could not load installed app devices.');
    }
    if (notifRes.status === 'fulfilled') {
      setData(notifRes.value);
      if (!instRes || instRes.status === 'rejected') {
        if (notifRes.value.installStats) {
          setInstallData({
            installStats: notifRes.value.installStats,
            installs: notifRes.value.installs ?? [],
          });
          setInstallFailed('');
        }
      }
    } else {
      fail((notifRes.reason as Error)?.message || 'Could not load notification devices.');
    }
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  const stats = useMemo<Stats>(() => {
    if (!data) return computeStats([]);
    return data.stats ?? computeStats(data.devices);
  }, [data]);

  const installStats = useMemo<InstallStats>(() => {
    if (installData?.installStats) return installData.installStats;
    if (data?.installStats) return data.installStats;
    return {
      total: 0,
      android: 0,
      ios: 0,
      desktop: 0,
      signedIn: 0,
      guest: 0,
      alertsGranted: 0,
      alertsPending: 0,
      alertsBlocked: 0,
      addedLast7Days: 0,
    };
  }, [installData, data]);

  const installsList = installData?.installs ?? data?.installs ?? [];

  const browserList = useMemo(
    () => Object.entries(stats.browsers).sort((a, b) => b[1] - a[1]),
    [stats.browsers],
  );

  const targetCount = useMemo(() => {
    if (target === 'Android') return stats.android;
    if (target === 'iPhone or iPad') return stats.ios;
    if (target === 'Desktop') return stats.desktop;
    return stats.total;
  }, [target, stats]);

  const filteredDevices = useMemo(() => {
    const devices = data?.devices ?? [];
    const q = query.trim().toLowerCase();
    return devices.filter((d) => {
      if (filter === 'Android' && d.platform !== 'Android') return false;
      if (filter === 'iPhone or iPad' && d.platform !== 'iPhone or iPad') return false;
      if (filter === 'Desktop' && d.platform !== 'Desktop') return false;
      if (filter === 'app' && d.mode !== 'app') return false;
      if (filter === 'browser' && d.mode !== 'browser') return false;
      if (filter === 'signed-in' && !d.email) return false;
      if (filter === 'guest' && d.email) return false;
      if (!q) return true;
      const hay = `${d.email || 'guest'} ${d.platform} ${d.browser || ''} ${d.mode === 'app' ? 'installed app pwa' : d.mode === 'browser' ? 'browser tab' : ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [data, filter, query]);

  async function send(test: boolean) {
    if (!data || busy || !title.trim() || !body.trim()) return;
    if (!test && !targetCount) return;
    if (
      !test &&
      !confirm(
        `Send “${title.trim()}” to ${targetCount} ${targetLabel(target)} (includes both guests and signed-in users)?`,
      )
    ) {
      return;
    }
    setBusy(true);
    setStatus('Sending…');
    try {
      const result = await post<Result>('/admin/notifications', {
        title,
        body,
        path,
        test,
        ...(test ? {} : { target }),
      });
      setStatus((test ? 'Test · ' : 'Broadcast · ') + outcome(result));
      await load();
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const subText = failed && installFailed
    ? 'Could not load device data'
    : data || installData
      ? `${installStats.total} installed app${installStats.total === 1 ? '' : 's'} · ${stats.total} push alert device${stats.total === 1 ? '' : 's'} (${stats.android} Android · ${stats.ios} iOS · ${stats.desktop} Desktop)`
      : 'Loading devices…';

  const platformCards = [
    {
      label: 'Total devices',
      value: stats.total,
      note: stats.addedLast7Days > 0 ? `+${stats.addedLast7Days} in last 7 days` : 'No new in last 7 days',
      share: null as number | null,
      bar: 'bg-maroon',
      icon: <Bell size={18} className="text-maroon" aria-hidden="true" />,
      filterKey: 'all' as FilterKey,
    },
    {
      label: 'Android',
      value: stats.android,
      note: `${pct(stats.android, stats.total)}% of devices`,
      share: pct(stats.android, stats.total),
      bar: 'bg-sage',
      icon: <Smartphone size={18} className="text-sage" aria-hidden="true" />,
      filterKey: 'Android' as FilterKey,
    },
    {
      label: 'iPhone / iPad',
      value: stats.ios,
      note: `${pct(stats.ios, stats.total)}% of devices (iOS)`,
      share: pct(stats.ios, stats.total),
      bar: 'bg-maroon',
      icon: <Smartphone size={18} className="text-maroon" aria-hidden="true" />,
      filterKey: 'iPhone or iPad' as FilterKey,
    },
    {
      label: 'Desktop',
      value: stats.desktop,
      note: `${pct(stats.desktop, stats.total)}% of devices`,
      share: pct(stats.desktop, stats.total),
      bar: 'bg-gold',
      icon: <Monitor size={18} className="text-gold" aria-hidden="true" />,
      filterKey: 'Desktop' as FilterKey,
    },
  ];

  const filterOptions: { key: FilterKey; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: stats.total },
    { key: 'Android', label: 'Android', count: stats.android },
    { key: 'iPhone or iPad', label: 'iPhone / iPad', count: stats.ios },
    { key: 'Desktop', label: 'Desktop', count: stats.desktop },
    { key: 'app', label: 'Installed app', count: stats.installedApp },
    { key: 'browser', label: 'Browser tab', count: stats.browserTab },
    { key: 'signed-in', label: 'Signed-in', count: stats.signedIn },
    { key: 'guest', label: 'Guest', count: stats.guest },
  ];

  const targetOptions: { key: Target; label: string; count: number }[] = [
    { key: 'all', label: 'All devices', count: stats.total },
    { key: 'Android', label: 'Android only', count: stats.android },
    { key: 'iPhone or iPad', label: 'iOS only', count: stats.ios },
    { key: 'Desktop', label: 'Desktop only', count: stats.desktop },
  ];

  return (
    <div className="max-w-5xl space-y-5">
      <PageHead
        title="App notifications"
        sub={subText}
        actions={
          <button
            type="button"
            className="btn-ghost min-h-[42px] px-4"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            Refresh
          </button>
        }
      />

      {failed && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
          Could not load push alert devices: {failed}{' '}
          <button type="button" className="underline" onClick={() => void load()}>
            Retry
          </button>
        </p>
      )}
      {installFailed && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
          Could not load installed app devices: {installFailed}{' '}
          <button type="button" className="underline" onClick={() => void load()}>
            Retry
          </button>
        </p>
      )}
      {status && (
        <p role="status" className="rounded-xl border border-line bg-paper p-3 text-sm font-medium">
          {status}
        </p>
      )}

      {data && !data.ready && (
        <Box>
          <b>Finish Firebase setup</b>
          <p className="mt-1 text-sm text-muted">
            Check Firebase Admin, the web app ID and API key. Add FIREBASE_MESSAGING_SENDER_ID and
            FIREBASE_VAPID_PUBLIC_KEY in Hostinger, then redeploy.
          </p>
        </Box>
      )}

      {/* Installed App (PWA) Devices — completely separate from Email Subscribers and Push Alerts */}
      <Box title={`Installed app devices (${installStats.total})`}>
        <p className="mb-4 text-sm text-muted">
          Completely separate from Email Subscribers. Every phone or computer that installs or opens the Tarun Silks
          app appears here automatically — even if they have not enabled push notifications yet.
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-line bg-paper p-3">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-muted">
              <span>Installed</span>
              <Download size={14} className="text-maroon" aria-hidden="true" />
            </div>
            <p className="mt-1 font-serif text-2xl leading-none tabular-nums">{installStats.total}</p>
            <p className="mt-1 text-[11px] text-muted">
              {installStats.addedLast7Days > 0 ? `+${installStats.addedLast7Days} last 7 days` : 'Updated on app open'}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-paper p-3">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-muted">
              <span>Android</span>
              <Smartphone size={14} className="text-sage" aria-hidden="true" />
            </div>
            <p className="mt-1 font-serif text-2xl leading-none tabular-nums">{installStats.android}</p>
            <p className="mt-1 text-[11px] text-muted">{pct(installStats.android, installStats.total)}% of installs</p>
          </div>
          <div className="rounded-xl border border-line bg-paper p-3">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-muted">
              <span>iPhone / iPad</span>
              <Smartphone size={14} className="text-maroon" aria-hidden="true" />
            </div>
            <p className="mt-1 font-serif text-2xl leading-none tabular-nums">{installStats.ios}</p>
            <p className="mt-1 text-[11px] text-muted">{pct(installStats.ios, installStats.total)}% of installs</p>
          </div>
          <div className="rounded-xl border border-line bg-paper p-3">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-muted">
              <span>Desktop</span>
              <Monitor size={14} className="text-gold" aria-hidden="true" />
            </div>
            <p className="mt-1 font-serif text-2xl leading-none tabular-nums">{installStats.desktop}</p>
            <p className="mt-1 text-[11px] text-muted">{pct(installStats.desktop, installStats.total)}% of installs</p>
          </div>
        </div>
        {installStats.total > 0 && (
          <p className="mt-3 text-xs text-muted">
            Alerts status inside installed app: <strong className="text-sage">{installStats.alertsGranted} allowed</strong>
            {' · '}
            <strong>{installStats.alertsPending} not tapped yet</strong>
            {installStats.alertsBlocked > 0 && (
              <>
                {' · '}
                <strong className="text-danger">{installStats.alertsBlocked} blocked</strong>
              </>
            )}
            {' · '}
            {installStats.signedIn} signed-in · {installStats.guest} guest
          </p>
        )}
        {installStats.total > 0 && stats.total === 0 && (
          <p className="mt-3 rounded-xl border border-gold/40 bg-gold/10 p-3 text-xs">
            Your app is installed on <strong>{installStats.total}</strong> device(s), but none have tapped{' '}
            <strong>Enable alerts → Allow</strong> yet. Open the installed app and tap <strong>Enable alerts</strong>{' '}
            once to receive push notifications.
          </p>
        )}
        {installsList.length > 0 && (
          <div className="mt-4 overflow-x-auto border-t border-line pt-3">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead className="text-muted">
                <tr>
                  <th className="py-1.5 pr-3 font-normal">User</th>
                  <th className="py-1.5 px-3 font-normal">Platform</th>
                  <th className="py-1.5 px-3 font-normal">Browser</th>
                  <th className="py-1.5 px-3 font-normal">Alerts</th>
                  <th className="py-1.5 pl-3 text-right font-normal">Last opened</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {installsList.slice(0, 15).map((inst, idx) => (
                  <tr key={`${inst.at}-${idx}`}>
                    <td className="py-2 pr-3">{inst.email || 'Guest'}</td>
                    <td className="py-2 px-3">{platformLabel(inst.platform)}</td>
                    <td className="py-2 px-3 text-muted">{inst.browser || '—'}</td>
                    <td className="py-2 px-3">
                      {inst.alerts === 'granted' ? (
                        <span className="text-sage font-medium">Allowed</span>
                      ) : inst.alerts === 'denied' ? (
                        <span className="text-danger">Blocked</span>
                      ) : (
                        <span className="text-muted">Not enabled</span>
                      )}
                    </td>
                    <td className="py-2 pl-3 text-right text-muted tabular-nums">
                      {new Date(inst.at).toLocaleString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Box>

      {/* Push-enabled platform breakdown KPI cards */}
      <h2 className="pt-2 font-serif text-xl">Notification-enabled devices ({stats.total})</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {platformCards.map((c) => {
          const active = filter === c.filterKey;
          return (
            <button
              key={c.label}
              type="button"
              onClick={() => setFilter(c.filterKey)}
              className={`card p-4 text-left transition-colors ${active ? 'border-maroon ring-1 ring-maroon/20' : 'hover:border-gold'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] uppercase tracking-wider text-muted">{c.label}</span>
                {c.icon}
              </div>
              <p className="mt-2 font-serif text-3xl leading-none tabular-nums">{c.value}</p>
              <p className="mt-1.5 text-[12px] text-muted">{c.note}</p>
              {c.share !== null && (
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-line">
                  <div className={`h-full rounded-full ${c.bar}`} style={{ width: `${c.share}%` }} />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Audience breakdown: Installed app vs Browser, Signed-in vs Guest, Browsers */}
      <Box title="Device breakdown">
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="flex items-center gap-1.5 font-medium">
                <Globe size={15} className="text-muted" aria-hidden="true" />
                Installed app vs. browser tab
              </span>
              <span className="text-xs text-muted tabular-nums">{stats.total} total</span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-line">
              {stats.total > 0 && (
                <>
                  <div
                    className="h-full bg-maroon"
                    style={{ width: `${pct(stats.installedApp, stats.total)}%` }}
                    title={`Installed app: ${stats.installedApp}`}
                  />
                  <div
                    className="h-full bg-gold"
                    style={{ width: `${pct(stats.browserTab, stats.total)}%` }}
                    title={`Browser tab: ${stats.browserTab}`}
                  />
                </>
              )}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-maroon" />
                Installed app (PWA): <strong className="tabular-nums">{stats.installedApp}</strong>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-gold" />
                Browser tab: <strong className="tabular-nums">{stats.browserTab}</strong>
              </span>
              {stats.unknownMode > 0 && (
                <span className="flex items-center gap-1.5 text-muted">
                  <span className="h-2.5 w-2.5 rounded-full bg-line" />
                  Earlier registration: <strong className="tabular-nums">{stats.unknownMode}</strong>
                </span>
              )}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="flex items-center gap-1.5 font-medium">
                <Users size={15} className="text-muted" aria-hidden="true" />
                Signed-in vs. guest
              </span>
              <span className="text-xs text-muted tabular-nums">{stats.total} total</span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-line">
              {stats.total > 0 && (
                <>
                  <div
                    className="h-full bg-sage"
                    style={{ width: `${pct(stats.signedIn, stats.total)}%` }}
                    title={`Signed-in: ${stats.signedIn}`}
                  />
                  <div
                    className="h-full bg-muted/40"
                    style={{ width: `${pct(stats.guest, stats.total)}%` }}
                    title={`Guest: ${stats.guest}`}
                  />
                </>
              )}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-sage" />
                Signed-in customers: <strong className="tabular-nums">{stats.signedIn}</strong>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-muted/40" />
                Guest devices: <strong className="tabular-nums">{stats.guest}</strong>
              </span>
            </div>
          </div>
        </div>

        {browserList.length > 0 && (
          <div className="mt-5 border-t border-line pt-4">
            <p className="mb-2 text-xs uppercase tracking-wider text-muted">By browser</p>
            <div className="flex flex-wrap gap-2">
              {browserList.map(([name, count]) => (
                <span key={name} className="rounded-full border border-line bg-paper px-3 py-1 text-xs tabular-nums">
                  {name === 'Unknown' ? 'Pending refresh' : name} · <strong>{count}</strong>
                </span>
              ))}
            </div>
          </div>
        )}
      </Box>

      {/* Send notification composer */}
      <Box title="Send a notification">
        <div className="grid gap-4">
          <Field label={`Notification title (${title.length}/65)`}>
            <input
              className="field"
              maxLength={65}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="New Kanchipattu arrivals"
            />
          </Field>
          <Field label={`Message (${body.length}/180)`}>
            <textarea
              className="field"
              maxLength={180}
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Explore this week’s silk sarees."
            />
          </Field>
          <Field label="Open on tap" hint="Use /, /shop, /track, /collections/handle or /products/slug.">
            <div className="space-y-2">
              <input className="field" value={path} onChange={(e) => setPath(e.target.value)} />
              <div className="flex flex-wrap gap-1.5">
                {['/shop', '/', '/track'].map((quick) => (
                  <button
                    key={quick}
                    type="button"
                    className="chip text-xs"
                    aria-pressed={path === quick}
                    onClick={() => setPath(quick)}
                  >
                    {quick === '/' ? 'Home (/)' : quick}
                  </button>
                ))}
              </div>
            </div>
          </Field>

          <div>
            <span className="label">Target audience</span>
            <div className="flex flex-wrap gap-2">
              {targetOptions.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  className="chip text-xs"
                  aria-pressed={target === opt.key}
                  onClick={() => setTarget(opt.key)}
                >
                  {opt.label} ({opt.count})
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-line bg-paper p-4">
            <img src="/icons/icon-192.png" className="h-11 w-11 rounded-xl" alt="" />
            <div className="min-w-0 break-words">
              <small className="text-muted">Tarun Silk House · Preview</small>
              <p className="font-semibold">{title || 'Your title'}</p>
              <p className="text-sm">{body || 'Your message'}</p>
            </div>
          </div>

          <p className="text-xs text-muted">
            For a test, sign in with your admin email in the installed app or browser and enable alerts. Tests go only
            to devices linked to your email.
          </p>

          <fieldset
            disabled={busy || !!failed || !data?.ready || !title.trim() || !body.trim()}
            className="flex flex-wrap gap-3 disabled:opacity-50"
          >
            <button type="button" className="btn-ghost px-5" onClick={() => void send(true)}>
              Send test
            </button>
            <button
              type="button"
              className="btn-primary px-5"
              disabled={!targetCount}
              onClick={() => void send(false)}
            >
              <Send size={15} aria-hidden="true" />
              Send to {targetLabel(target)} ({targetCount})
            </button>
          </fieldset>

          {data?.last && (
            <div className="flex flex-wrap items-start gap-2 rounded-xl border border-line bg-paper p-3 text-xs">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-sage" aria-hidden="true" />
              <div>
                <p className="font-medium">
                  Last broadcast · {data.last.title}
                  {data.last.target && data.last.target !== 'all' ? ` · Target: ${data.last.target}` : ''}
                </p>
                <p className="text-muted">
                  {new Date(data.last.at).toLocaleString('en-IN')} · {outcome(data.last)}
                </p>
              </div>
            </div>
          )}
        </div>
      </Box>

      {/* Filterable registered devices list */}
      <Box title={`Registered devices (${filteredDevices.length}${filteredDevices.length !== stats.total ? ` of ${stats.total}` : ''})`}>
        <p className="mb-4 text-sm text-muted">
          Includes every device that tapped Allow on notifications — both guests and signed-in customers (separate
          from email newsletter subscribers). Older devices will update their Installed app / Browser details
          automatically the next time they open the app.
        </p>

        <div className="mb-4 space-y-3">
          <div className="relative max-w-md">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              className="field pl-10"
              placeholder="Search by email, Android, iOS, Chrome, Safari…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {filterOptions.map((opt) => (
              <button
                key={opt.key}
                type="button"
                className="chip text-xs"
                aria-pressed={filter === opt.key}
                onClick={() => setFilter(opt.key)}
              >
                {opt.label} ({opt.count})
              </button>
            ))}
          </div>
        </div>

        {!data && loading ? (
          <p className="py-6 text-center text-sm text-muted">Loading devices…</p>
        ) : filteredDevices.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">
            {stats.total === 0
              ? 'No devices have enabled alerts yet.'
              : 'No devices match this filter or search.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-line text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="py-2.5 pr-3 font-normal">Customer</th>
                  <th className="py-2.5 px-3 font-normal">Platform</th>
                  <th className="py-2.5 px-3 font-normal">Opened in</th>
                  <th className="py-2.5 px-3 font-normal">Browser</th>
                  <th className="py-2.5 pl-3 text-right font-normal">Last active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredDevices.map((d, i) => (
                  <tr key={`${d.at}-${i}`} className="hover:bg-blush/30">
                    <td className="py-3 pr-3">
                      <span className="flex items-center gap-2">
                        <User size={14} className="shrink-0 text-muted" aria-hidden="true" />
                        <span className={d.email ? 'break-all font-medium' : 'text-muted'}>
                          {d.email || 'Guest'}
                        </span>
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/15 px-2.5 py-0.5 text-xs">
                        <PlatformIcon platform={d.platform} size={13} />
                        {platformLabel(d.platform)}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      {d.mode === 'app' ? (
                        <span className="inline-flex items-center rounded-full bg-maroon/10 px-2.5 py-0.5 text-xs font-medium text-maroon">
                          Installed app
                        </span>
                      ) : d.mode === 'browser' ? (
                        <span className="inline-flex items-center rounded-full bg-line px-2.5 py-0.5 text-xs">
                          Browser tab
                        </span>
                      ) : (
                        <span className="text-xs text-muted">Pending refresh</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs text-muted">{d.browser || '—'}</td>
                    <td className="py-3 pl-3 text-right text-xs text-muted tabular-nums">
                      {new Date(d.at).toLocaleString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Box>
    </div>
  );
}
