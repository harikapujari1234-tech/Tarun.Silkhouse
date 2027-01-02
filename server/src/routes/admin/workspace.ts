import { read, catalogueRows } from './reads.ts';
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma, Prisma } from '../../db.ts';
import { ah, badRequest, conflict, parse, forbidden } from '../../lib/errors.ts';
import { bump } from '../../lib/cache.ts';
import { adminEmails } from '../../env.ts';
import {
  exchangeClaimSchema,
  exchangeKey,
  getExchangeClaim,
  getReturnsPolicy,
  RETURN_STAGES,
  RETURNS_POLICY_KEY,
  returnsPolicySchema,
} from '../../lib/returns.ts';

export const workspace = Router();
const role = z.enum(['manager', 'catalogue', 'orders', 'payments']);
workspace.use(
  ah(async (req, res, next) => {
    const email = req.user?.email?.toLowerCase() ?? '';
    const owner = adminEmails.includes(email);
    res.set('Cache-Control', 'private, no-store');
    if (!owner) {
      const row = await prisma.setting.findUnique({ where: { key: 'access:' + email } });
      const access = row?.value ?? 'manager';
      const segment = (req.path.split('/')[1]??'').toLowerCase();
      const allowed =
        segment === 'permissions' ||
        access === 'manager' ||
        (access === 'catalogue' &&
          ['products', 'collections', 'categories', 'media', 'inventory', 'supply', 'trending', 'best-sellers', 'instagram'].includes(segment)) ||
        (access === 'orders' && (segment === 'returns' || (segment === 'orders' && !/\/refund\/?$/i.test(req.path)))) ||
        (access === 'payments' &&
          (segment === 'returns' ||
            (segment === 'orders' && (req.method === 'GET' || /\/refund\/?$/i.test(req.path)))));
      if (!allowed || ['team', 'access', 'activity', 'backup'].includes(segment))
        throw forbidden('Ask the store owner for access to this section.');
    }
    if (!['GET', 'HEAD'].includes(req.method)) {
      const action = req.method + ' ' + req.path;
      res.once('finish', () => {
        if (res.statusCode < 400)
          void prisma.setting
            .create({
              data: {
                key: 'audit:' + Date.now() + ':' + randomUUID(),
                value: { email, action, at: new Date().toISOString() },
              },
            })
            .catch(() => console.warn('Audit write failed'));
      });
    }
    next();
  }),
);
workspace.get(
  '/access',
  ah(async (_, res) => {
    const rows = await prisma.setting.findMany({ where: { key: { startsWith: 'access:' } } });
    res.json(Object.fromEntries(rows.map((r) => [r.key.slice(7), r.value])));
  }),
);
workspace.put(
  '/access',
  ah(async (req, res) => {
    const b = parse(z.object({ email: z.string().email(), role }), req.body);
    const key = 'access:' + b.email.toLowerCase();
    await prisma.setting.upsert({ where: { key }, create: { key, value: b.role }, update: { value: b.role } });
    res.json({ ok: true });
  }),
);
workspace.get(
  '/activity',
  ah(async (_, res) => {
    const rows = await prisma.setting.findMany({
      where: { key: { startsWith: 'audit:' } },
      orderBy: { key: 'desc' },
      take: 100,
    });
    res.json(rows.map((r) => r.value));
  }),
);
const snapshot = z.object({
  id: z.string(),
  price: z.number().positive().max(10000000),
  mrp: z.number().positive().max(10000000),
  stock: z.record(z.string(), z.number().int().min(0).max(100000)),
});
const batch = z
  .array(z.object({ before: snapshot, after: snapshot }))
  .min(1)
  .max(500);
async function apply(tx: Prisma.TransactionClient, changes: z.infer<typeof batch>) {
  for (const { before: a, after: b } of changes) {
    if (a.id !== b.id || b.price > b.mrp) throw badRequest('Selling price must not exceed MRP.');
    const result = await tx.product.updateMany({
      where: { id: a.id, price: Math.round(a.price * 100), mrp: Math.round(a.mrp * 100) },
      data: { price: Math.round(b.price * 100), mrp: Math.round(b.mrp * 100) },
    });
    if (!result.count) throw conflict('Price changed since you opened this list. Refresh and retry.');
    if (
      await tx.productColour.count({ where: { productId: a.id, priceDelta: { lte: -Math.round(b.price * 100) } } })
    )
      throw badRequest('A colour price would be zero or negative.');
    for (const [id, stock] of Object.entries(b.stock)) {
      if (a.stock[id] === stock) continue;
      if (
        a.stock[id] === undefined ||
        !(
          await tx.productColour.updateMany({
            where: { id, productId: a.id, stock: a.stock[id] },
            data: { stock },
          })
        ).count
      )
        throw conflict('Stock changed since you opened this list. Refresh and retry.');
    }
  }
}
workspace.post(
  '/inventory/save',
  ah(async (req, res) => {
    const changes = parse(batch, req.body.changes);
    const key = 'undo:' + req.user!.id;
    await prisma.$transaction(
      async (tx) => {
        await apply(tx, changes);
        const value = { changes, at: Date.now() };
        await tx.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
        await tx.setting.create({
          data: {
            key: 'history:' + Date.now() + ':' + randomUUID(),
            value: { ...value, email: req.user!.email ?? '', note: String(req.body.note ?? '').slice(0, 120) },
          },
        });
      },
      { timeout: 60000 },
    );
    bump();
    res.json({ ok: true });
  }),
);
workspace.get(
  '/inventory/log',
  ah(async (req, res) => {
    const rows = await prisma.setting.findMany({
      where: { key: { startsWith: 'history:' } },
      orderBy: { key: 'desc' },
      take: 20,
    });
    res.json(rows.map((r) => r.value));
  }),
);
workspace.post(
  '/inventory/undo',
  ah(async (req, res) => {
    const key = 'undo:' + req.user!.id;
    await prisma.$transaction(
      async (tx) => {
        const row = await tx.setting.findUnique({ where: { key } });
        if (!row) throw badRequest('No change to undo.');
        const changes = parse(batch, (row.value as { changes: unknown }).changes).map(({ before, after }) => ({
          before: after,
          after: before,
        }));
        await apply(tx, changes);
        await tx.setting.delete({ where: { key } });
        await tx.setting.create({
          data: {
            key: 'history:' + Date.now() + ':' + randomUUID(),
            value: { changes, at: Date.now(), email: req.user!.email ?? '', note: 'Undo' },
          },
        });
      },
      { timeout: 60000 },
    );
    bump();
    res.json({ ok: true });
  }),
);
workspace.post(
  '/inventory/action',
  ah(async (req, res) => {
    const b = parse(
      z.object({
        ids: z.array(z.string().min(1)).min(1).max(500),
        action: z.enum(['trash', 'restore', 'add', 'move', 'show', 'hide']),
        target: z.string().optional(),
        source: z.string().optional(),
      }),
      req.body,
    );
    await prisma.$transaction(
      async (tx) => {
        if (['add', 'move'].includes(b.action)) {
          if (!b.target || !(await tx.collection.findFirst({ where: { id: b.target, isRuleBased: false } })))
            throw badRequest('Choose a manual collection.');
          if (b.action === 'move') {
            if (!b.source || b.source === b.target)
              throw badRequest('Choose different source and destination collections.');
            await tx.collectionProduct.deleteMany({ where: { productId: { in: b.ids }, collectionId: b.source } });
          }
          await tx.collectionProduct.createMany({
            data: b.ids.map((productId) => ({ productId, collectionId: b.target! })),
            skipDuplicates: true,
          });
        } else {
          const keys = b.ids.map((id) => 'trash:' + id);
          if (b.action === 'trash')
            await tx.setting.createMany({ data: keys.map((key) => ({ key, value: true })), skipDuplicates: true });
          else if (b.action === 'restore') await tx.setting.deleteMany({ where: { key: { in: keys } } });
          else if (await tx.setting.count({ where: { key: { in: keys } } }))
            throw badRequest('Restore items before publishing.');
          await tx.product.updateMany({ where: { id: { in: b.ids } }, data: { isActive: b.action === 'show' } });
        }
      },
      { timeout: 30000 },
    );
    bump();
    res.json({ ok: true });
  }),
);
workspace.get(
  '/reports',
  ah(async (req, res) => {
    const month = parse(z.string().regex(/^20\d\d-(0[1-9]|1[012])$/), req.query.month);
    const start = new Date(month + '-01T00:00:00+05:30'),
      end = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 1) - 19800000);
    const products = await catalogueRows();
    const titles = new Map((await read('titles', prisma.collection.findMany({
      select: { id: true, title: true },
    }))).map(c => [c.id, c.title]));
    const orders = await read('monthly-orders', prisma.order.findMany({
      where: {
        createdAt: { gte: start, lt: end },
        status: { notIn: ['CANCELLED', 'RETURNED', 'PENDING_PAYMENT'] },
      },
      select: { email: true, total: true, paymentMethod: true, shipState: true,
        items: { select: { productId: true, qty: true } },
        payments: { select: { refundedAmount: true } } },
    }));
    const specs = await read('costs', prisma.$queryRaw<{key: string, data: string}[]>`SELECT \`key\`, CAST(\`value\` AS CHAR) AS data FROM \`Setting\` WHERE \`key\` LIKE 'spec:%'`);
    const wishes = await read('wishlist', prisma.wishlistItem.groupBy({ by: ['productId'], _count: true }));
    const carts = await read('carts', prisma.cartItem.groupBy({ by: ['productId'], _sum: { qty: true } }));
    const prior = await read('prior-orders', prisma.order.findMany({
      where: { createdAt: { lt: start }, status: { notIn: ['CANCELLED', 'RETURNED', 'PENDING_PAYMENT'] } },
      select: { email: true }, distinct: ['email'],
    }));
    const expense = await read('expenses', prisma.setting.findUnique({ where: { key: 'expense:' + month } }));
    const customer = new Set(prior.map((o) => o.email)),
      customers = new Set(orders.map((o) => o.email));
    const costs = new Map<string, number>();
    for (const spec of specs) {
      try {
        const cost = JSON.parse(spec.data)?.cost;
        if (cost != null && cost !== '' && Number.isFinite(Number(cost))) costs.set(spec.key.slice(5), Number(cost));
      } catch { /* Count invalid costs as missing below. */ }
    }
    const units = new Map<string, number>(),
      regions = new Map<string, number>(),
      collection = new Map<string, number>();
    let revenue = 0,
      cost = 0,
      missing = 0,
      cod = 0,
      prepaid = 0;
    for (const o of orders) {
      const amount = o.total - o.payments.reduce((n, p) => n + p.refundedAmount, 0);
      revenue += amount;
      if (o.paymentMethod === 'COD') cod += amount;
      else prepaid += amount;
      regions.set(o.shipState, (regions.get(o.shipState) || 0) + amount);
      for (const line of o.items) {
        const id = line.productId ?? '',
          price = costs.get(id);
        if (price == null) missing += line.qty;
        else cost += Math.round(price * 100) * line.qty;
        units.set(id, (units.get(id) || 0) + line.qty);
      }
    }
    const catalog = products.map((p) => {
      const sold = units.get(p.id) || 0;
      for (const c of p.collections) {
        const title = titles.get(c.collectionId);
        if (title) collection.set(title, (collection.get(title) || 0) + sold);
      }
      return {
        name: p.name,
        sold,
        views: p.popularity,
        wishes: wishes.find((w) => w.productId === p.id)?._count ?? 0,
        inCarts: carts.find((c) => c.productId === p.id)?._sum.qty ?? 0,
        stock: p.colours.reduce((a, c) => a + c.stock, 0),
      };
    });
    res.json({
      revenue,
      prepaid,
      cod,
      orders: orders.length,
      cost,
      missing,
      expenses: expense?.value ?? 0,
      customers: customers.size,
      returning: [...customers].filter((e) => customer.has(e)).length,
      regions: [...regions],
      collections: [...collection],
      catalog,
    });
  }),
);
workspace.put(
  '/reports/expenses',
  ah(async (req, res) => {
    const { month, amount } = parse(
      z.object({ month: z.string().regex(/^20\d\d-(0[1-9]|1[012])$/), amount: z.number().nonnegative() }),
      req.body,
    );
    const key = 'expense:' + month,
      value = Math.round(amount * 100);
    await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
    res.json({ ok: true });
  }),
);
workspace.get(
  '/permissions',
  ah(async (req, res) => {
    const email = req.user!.email ?? '';
    const role = adminEmails.includes(email)
      ? 'owner'
      : ((await prisma.setting.findUnique({ where: { key: 'access:' + email } }))?.value ?? 'manager');
    res.json({ role });
  }),
);
workspace.get(
  '/orders/:id/exchange',
  ah(async (req, res) => {
    res.json((await getExchangeClaim(req.params.id)) ?? {});
  }),
);
workspace.put(
  '/orders/:id/exchange',
  ah(async (req, res) => {
    const b = parse(
      z.object({
        stage: z.enum(RETURN_STAGES),
        notes: z.string().max(2000).default(''),
        reply: z.string().max(1000).default(''),
        video: z.union([z.literal(''), z.string().url().startsWith('https://').max(1200)]).default(''),
      }),
      req.body,
    );
    const key = exchangeKey(req.params.id);
    await prisma.order.findUniqueOrThrow({ where: { id: req.params.id } });
    const prev = await getExchangeClaim(req.params.id);
    const now = new Date().toISOString();
    const next = {
      ...(prev ?? { reason: '', description: '', requestedBy: 'admin' as const, requestedAt: now }),
      stage: b.stage,
      notes: b.notes,
      reply: b.reply,
      video: b.video,
      updatedAt: now,
    };
    await prisma.setting.upsert({ where: { key }, create: { key, value: next }, update: { value: next } });
    bump();
    res.json({ ok: true, claim: next });
  }),
);
workspace.get(
  '/returns',
  ah(async (_req, res) => {
    const [policy, rows] = await Promise.all([
      getReturnsPolicy(),
      prisma.setting.findMany({ where: { key: { startsWith: 'exchange:' } } }),
    ]);
    const claims: { orderId: string; claim: z.infer<typeof exchangeClaimSchema> }[] = [];
    for (const r of rows) {
      const parsed = exchangeClaimSchema.safeParse(r.value);
      if (parsed.success) claims.push({ orderId: r.key.slice('exchange:'.length), claim: parsed.data });
    }
    const orders = claims.length
      ? await prisma.order.findMany({
          where: { id: { in: claims.map((c) => c.orderId) } },
          select: {
            id: true,
            number: true,
            shipName: true,
            phone: true,
            email: true,
            shipCity: true,
            total: true,
            status: true,
            paymentMethod: true,
            createdAt: true,
            _count: { select: { items: true } },
          },
        })
      : [];
    const byId = new Map(orders.map((o) => [o.id, o]));
    const items = claims
      .map(({ orderId, claim }) => {
        const order = byId.get(orderId);
        if (!order) return null;
        return {
          orderId,
          orderNumber: order.number,
          customerName: order.shipName,
          phone: order.phone,
          email: order.email,
          city: order.shipCity,
          total: order.total,
          orderStatus: order.status,
          paymentMethod: order.paymentMethod,
          itemsCount: order._count.items,
          orderDate: order.createdAt,
          ...claim,
        };
      })
      .filter(Boolean)
      .sort((a, b) => (b!.updatedAt || b!.requestedAt).localeCompare(a!.updatedAt || a!.requestedAt));
    res.json({ policy, items });
  }),
);
workspace.put(
  '/returns/policy',
  ah(async (req, res) => {
    const policy = parse(returnsPolicySchema, req.body);
    await prisma.setting.upsert({
      where: { key: RETURNS_POLICY_KEY },
      create: { key: RETURNS_POLICY_KEY, value: policy },
      update: { value: policy },
    });
    bump();
    res.json({ policy });
  }),
);
