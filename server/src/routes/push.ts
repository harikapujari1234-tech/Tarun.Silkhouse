import { Router } from 'express';
import { createHash } from 'node:crypto';
import { getMessaging } from 'firebase-admin/messaging';
import { z } from 'zod';
import { prisma } from '../db.ts';
import { firebaseStatus } from '../lib/auth.ts';
import { env } from '../env.ts';
import { ah, badRequest, parse, forbidden } from '../lib/errors.ts';

export const devices = Router();
export const broadcasts = Router();
const token = z.string().min(30).max(4096).regex(/^[a-zA-Z0-9:_.-]+$/);
const deviceKey = (value: string) => 'push:' + createHash('sha256').update(value).digest('hex');
const installKey = (value: string) => 'appinst:' + createHash('sha256').update(value).digest('hex');
const platform = z.enum(['Android', 'iPhone or iPad', 'Desktop']);
const mode = z.enum(['app', 'browser']);
const subscription = z.object({
  token,
  platform,
  email: z.string().nullable(),
  at: z.string(),
  mode: mode.optional(),
  browser: z.string().trim().max(40).optional(),
});
const installRecord = z.object({
  deviceId: z.string().min(12).max(64).regex(/^[a-zA-Z0-9_-]+$/),
  platform,
  browser: z.string().trim().max(40).optional(),
  source: z.enum(['installed', 'standalone']).optional(),
  alerts: z.enum(['granted', 'denied', 'default']).optional(),
  email: z.string().nullable(),
  at: z.string(),
});
type Subscription = z.infer<typeof subscription>;
type InstallRecord = z.infer<typeof installRecord>;
const ready = () => firebaseStatus === 'initialized' && !!(env.FIREBASE_APP_ID && env.FIREBASE_WEB_API_KEY &&
  env.FIREBASE_MESSAGING_SENDER_ID && env.FIREBASE_VAPID_PUBLIC_KEY);

// Records installed PWA devices independently of whether push notifications are enabled.
devices.post('/install', ah(async (req, res) => {
  const b = parse(
    installRecord.pick({ deviceId: true, platform: true, browser: true, source: true, alerts: true }),
    req.body,
  );
  const key = installKey(b.deviceId);
  const existing = await prisma.setting.findUnique({ where: { key } });
  const prev = existing ? installRecord.safeParse(existing.value) : null;
  const value = {
    deviceId: b.deviceId,
    platform: b.platform,
    ...(b.browser ? { browser: b.browser } : {}),
    ...(b.source ? { source: b.source } : {}),
    ...(b.alerts ? { alerts: b.alerts } : {}),
    email: req.user?.email ?? (prev?.success ? prev.data.email : null),
    at: new Date().toISOString(),
  };
  await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  res.json({ ok: true });
}));

devices.post('/subscribe', ah(async (req, res) => {
  if (!ready()) throw badRequest('App alerts are not configured yet.');
  const b = parse(subscription.pick({ token: true, platform: true, mode: true, browser: true }), req.body);
  const key = deviceKey(b.token);
  const value = {
    token: b.token,
    platform: b.platform,
    ...(b.mode ? { mode: b.mode } : {}),
    ...(b.browser ? { browser: b.browser } : {}),
    email: req.user?.email ?? null,
    at: new Date().toISOString(),
  };
  await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  res.json({ ok: true });
}));
devices.post('/unsubscribe', ah(async (req, res) => {
  const b = parse(z.object({ token }), req.body);
  await prisma.setting.deleteMany({ where: { key: deviceKey(b.token) } });
  res.json({ ok: true });
}));

async function loadByPrefix(prefix: string): Promise<{ key: string; value: unknown }[]> {
  try {
    // Use proven `key: { in: ... }` pattern (same as settings.ts / returns.ts) to avoid MariaDB startsWith/collation quirks.
    const allKeys = await prisma.setting.findMany({ select: { key: true } });
    const matched = allKeys.map(r => r.key).filter(k => k.startsWith(prefix));
    if (!matched.length) return [];
    const rows = await prisma.setting.findMany({ where: { key: { in: matched } } });
    return rows.map(row => {
      let value: unknown = row.value;
      if (typeof value === 'string') {
        try { value = JSON.parse(value); } catch { /* keep raw string */ }
      }
      return { key: row.key, value };
    });
  } catch (err) {
    console.error('[push] loadByPrefix failed for', prefix, err);
    throw err;
  }
}

async function audience(): Promise<Subscription[]> {
  const rows = await loadByPrefix('push:');
  return rows.flatMap(row => {
    const v = subscription.safeParse(row.value);
    return v.success && deviceKey(v.data.token) === row.key ? [v.data] : [];
  });
}

async function installedDevices(): Promise<InstallRecord[]> {
  const rows = await loadByPrefix('appinst:');
  return rows.flatMap(row => {
    const v = installRecord.safeParse(row.value);
    return v.success && installKey(v.data.deviceId) === row.key ? [v.data] : [];
  });
}

function buildInstallStats(rows: InstallRecord[]) {
  const weekAgo = Date.now() - 7 * 86400000;
  const s = {
    total: rows.length,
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
  for (const d of rows) {
    if (d.platform === 'Android') s.android++;
    else if (d.platform === 'iPhone or iPad') s.ios++;
    else s.desktop++;
    if (d.email) s.signedIn++;
    else s.guest++;
    if (d.alerts === 'granted') s.alertsGranted++;
    else if (d.alerts === 'denied') s.alertsBlocked++;
    else s.alertsPending++;
    const ts = Date.parse(d.at);
    if (Number.isFinite(ts) && ts >= weekAgo) s.addedLast7Days++;
  }
  return s;
}

function buildStats(rows: Subscription[]) {
  const weekAgo = Date.now() - 7 * 86400000;
  const stats = {
    total: rows.length,
    android: 0,
    ios: 0,
    desktop: 0,
    signedIn: 0,
    guest: 0,
    installedApp: 0,
    browserTab: 0,
    unknownMode: 0,
    addedLast7Days: 0,
    browsers: {} as Record<string, number>,
  };
  for (const d of rows) {
    if (d.platform === 'Android') stats.android++;
    else if (d.platform === 'iPhone or iPad') stats.ios++;
    else stats.desktop++;
    if (d.email) stats.signedIn++;
    else stats.guest++;
    if (d.mode === 'app') stats.installedApp++;
    else if (d.mode === 'browser') stats.browserTab++;
    else stats.unknownMode++;
    const ts = Date.parse(d.at);
    if (Number.isFinite(ts) && ts >= weekAgo) stats.addedLast7Days++;
    const br = d.browser?.trim() || 'Unknown';
    stats.browsers[br] = (stats.browsers[br] || 0) + 1;
  }
  return stats;
}

// Standalone installed-app stats endpoint (independent of Firebase/push notifications).
broadcasts.get('/app-installs', ah(async (_req, res) => {
  const installsRaw = await installedDevices();
  const installs = installsRaw.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  res.json({
    installStats: buildInstallStats(installs),
    installs: installs.slice(0, 200).map(({ email, platform: p, browser, alerts, at }) => ({
      email,
      platform: p,
      browser: browser ?? null,
      alerts: alerts ?? 'default',
      at,
    })),
  });
}));

broadcasts.get('/notifications', ah(async (_req, res) => {
  const [rowsRaw, installsRaw, last] = await Promise.all([
    audience(),
    installedDevices(),
    prisma.setting.findUnique({ where: { key: 'last-broadcast' } }),
  ]);
  const rows = rowsRaw.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  const installs = installsRaw.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  res.json({
    ready: ready(),
    last: last?.value,
    stats: buildStats(rows),
    installStats: buildInstallStats(installs),
    installs: installs.slice(0, 200).map(({ email, platform: p, browser, alerts, at }) => ({
      email,
      platform: p,
      browser: browser ?? null,
      alerts: alerts ?? 'default',
      at,
    })),
    devices: rows.map(({ email, platform: p, mode: m, browser, at }) => ({
      email,
      platform: p,
      mode: m ?? null,
      browser: browser ?? null,
      at,
    })),
  });
}));

const message = z.object({
  title: z.string().trim().min(1).max(65),
  body: z.string().trim().min(1).max(180),
  path: z.string().regex(/^\/(?:shop|track|collections\/[a-z0-9-]+|products\/[a-z0-9-]+)?$/).max(220),
  test: z.boolean(),
  target: z.enum(['all', 'Android', 'iPhone or iPad', 'Desktop']).optional(),
});
let sending = false;
broadcasts.post('/notifications', ah(async (req, res) => {
  if (!ready()) throw badRequest('Complete Firebase Cloud Messaging setup first.');
  const { test, target, ...data } = parse(message, req.body);
  if (test && !req.user?.email) throw forbidden('Sign in with an admin email to test.');
  if (sending) throw badRequest('A send is already in progress.');
  sending = true;
  try {
    const scope = target ?? 'all';
    const tokens = (await audience())
      .filter(d => test ? d.email === req.user?.email : scope === 'all' || d.platform === scope)
      .map(d => d.token);
    if (!tokens.length) {
      throw badRequest(
        test
          ? 'Enable alerts while signed in with this admin email in the installed app or browser.'
          : scope === 'all'
            ? 'No subscribed devices.'
            : `No ${scope} devices subscribed.`,
      );
    }
    let accepted = 0, expired = 0;
    for (let i = 0; i < tokens.length; i += 50) {
      const batch = tokens.slice(i, i + 50);
      const result = await getMessaging().sendEachForMulticast({ tokens: batch, data, webpush: { headers: { TTL: '86400' } } });
      accepted += result.successCount;
      const stale = result.responses.flatMap((r, j) =>
        ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(r.error?.code ?? '')
          ? [deviceKey(batch[j]!)] : []);
      if (stale.length) await prisma.setting.deleteMany({ where: { key: { in: stale } } });
      expired += stale.length;
    }
    const value = { ...data, target: test ? 'test' : scope, accepted, failed: tokens.length - accepted, expired, at: new Date().toISOString() };
    if (!test) await prisma.setting.upsert({ where: { key: 'last-broadcast' }, create: { key: 'last-broadcast', value }, update: { value } });
    res.json(value);
  } finally { sending = false; }
}));
