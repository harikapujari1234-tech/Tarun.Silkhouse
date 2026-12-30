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
const token = z.string().min(30).max(4096).regex(/^[a-zA-Z0-9:_-]+$/);
const deviceKey = (value: string) => 'push:' + createHash('sha256').update(value).digest('hex');
const subscription = z.object({
  token, platform: z.enum(['Android', 'iPhone or iPad', 'Desktop']),
  email: z.string().nullable(), at: z.string(),
});
const ready = () => firebaseStatus === 'initialized' && !!(env.FIREBASE_APP_ID && env.FIREBASE_WEB_API_KEY &&
  env.FIREBASE_MESSAGING_SENDER_ID && env.FIREBASE_VAPID_PUBLIC_KEY);

devices.post('/subscribe', ah(async (req, res) => {
  if (!ready()) throw badRequest('App alerts are not configured yet.');
  const b = parse(subscription.pick({ token: true, platform: true }), req.body);
  const key = deviceKey(b.token);
  const value = { ...b, email: req.user?.email ?? null, at: new Date().toISOString() };
  await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  res.json({ ok: true });
}));
devices.post('/unsubscribe', ah(async (req, res) => {
  const b = parse(z.object({ token }), req.body);
  await prisma.setting.deleteMany({ where: { key: deviceKey(b.token) } });
  res.json({ ok: true });
}));

async function audience() {
  const rows = await prisma.setting.findMany({ where: { key: { gte: 'push:', lt: 'push;' } } });
  return rows.flatMap(row => {
    const v = subscription.safeParse(row.value);
    return v.success && deviceKey(v.data.token) === row.key ? [v.data] : [];
  });
}
broadcasts.get('/notifications', ah(async (_req, res) => {
  const rows = await audience();
  const last = await prisma.setting.findUnique({ where: { key: 'last-broadcast' } });
  res.json({ ready: ready(), last: last?.value, devices: rows.map(({ email, platform, at }) => ({ email, platform, at })) });
}));

const message = z.object({
  title: z.string().trim().min(1).max(65),
  body: z.string().trim().min(1).max(180),
  path: z.string().regex(/^\/(?:shop|track|collections\/[a-z0-9-]+|products\/[a-z0-9-]+)?$/).max(220),
  test: z.boolean(),
});
let sending = false;
broadcasts.post('/notifications', ah(async (req, res) => {
  if (!ready()) throw badRequest('Complete Firebase Cloud Messaging setup first.');
  const { test, ...data } = parse(message, req.body);
  if (test && !req.user?.email) throw forbidden('Sign in with an admin email to test.');
  if (sending) throw badRequest('A send is already in progress.');
  sending = true;
  try {
    const tokens = (await audience()).filter(d => !test || d.email === req.user?.email).map(d => d.token);
    if (!tokens.length) throw badRequest(test ? 'Enable alerts while signed in with this admin email in the installed app.' : 'No subscribed devices.');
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
    const value = { ...data, accepted, failed: tokens.length - accepted, expired, at: new Date().toISOString() };
    if (!test) await prisma.setting.upsert({ where: { key: 'last-broadcast' }, create: { key: 'last-broadcast', value }, update: { value } });
    res.json(value);
  } finally { sending = false; }
}));
