// Test helper: keeps settings, codes, orders and stock in memory in place of the database.
// Covers only the queries that checkout, order status and offers use.
const OPS = {
  in: (v, x) => x.includes(v),
  notIn: (v, x) => !x.includes(v),
  not: (v, x) => v !== x,
  gt: (v, x) => v > x,
  gte: (v, x) => v >= x,
  lt: (v, x) => v < x,
  lte: (v, x) => v <= x,
};
const plain = (x) => x && typeof x === 'object' && !(x instanceof Date) && !Array.isArray(x);
const match = (row, where = {}) =>
  Object.entries(where).every(([k, x]) => {
    if (x === undefined) return true;
    if (k === 'OR') return x.some((w) => match(row, w));
    const v = row[k] ?? null;
    if (!plain(x)) return v === x;
    return Object.entries(x).every(([op, y]) => {
      if (!OPS[op]) throw Error(`memory-db: unsupported filter ${k}.${op}`);
      return OPS[op](v, y);
    });
  });
const assign = (row, data) => {
  for (const [k, x] of Object.entries(data)) {
    if (x === undefined) continue;
    if (k === 'events') row.events.push({ note: null, createdAt: new Date(), ...x.create });
    else if (plain(x) && 'increment' in x) row[k] += x.increment;
    else if (plain(x) && 'decrement' in x) row[k] -= x.decrement;
    else row[k] = x;
  }
  return row;
};

export function memoryDb(db, colours) {
  let n = 0;
  const id = (p) => p + ++n;
  const t = { setting: [], coupon: [], order: [] };
  const use = (model, rows, create) => {
    const find = (where) => rows().find((r) => match(r, where)) ?? null;
    const need = (where) => {
      const r = find(where);
      if (!r) throw Error(`memory-db: no ${model} for ${JSON.stringify(where)}`);
      return r;
    };
    Object.assign(db[model], {
      findUnique: async ({ where }) => structuredClone(find(where)),
      findUniqueOrThrow: async ({ where }) => structuredClone(need(where)),
      findFirst: async ({ where }) => structuredClone(find(where)),
      findMany: async ({ where } = {}) => structuredClone(rows().filter((r) => match(r, where))),
      count: async ({ where } = {}) => rows().filter((r) => match(r, where)).length,
      update: async ({ where, data }) => structuredClone(assign(need(where), data)),
      updateMany: async ({ where, data }) => {
        const hit = rows().filter((r) => match(r, where));
        hit.forEach((r) => assign(r, data));
        return { count: hit.length };
      },
      create: async ({ data }) => structuredClone(create(data)),
      upsert: async ({ where, create: c, update }) => structuredClone(find(where) ? assign(find(where), update) : create(c)),
    });
  };
  const add = (rows, row) => (rows.push(row), row);
  use('setting', () => t.setting, (d) => {
    if (t.setting.some((r) => r.key === d.key)) throw Error('memory-db: duplicate setting ' + d.key);
    return add(t.setting, { ...d });
  });
  use('coupon', () => t.coupon, (d) =>
    add(t.coupon, { id: id('coupon'), minCart: 0, maxDiscount: null, usageLimit: null, usedCount: 0, perUser: null, expiresAt: null, isActive: true, createdAt: new Date(), ...d }));
  use('order', () => t.order, (d) => {
    const o = { ...d, id: id('order'), notes: null, courier: null, awb: null, trackingUrl: null, stockReleased: false, createdAt: new Date(), items: d.items.create, events: [] };
    assign(o, { events: d.events });
    o.payments = d.payments.create.map((p) => ({ razorpayOrderId: null, razorpayPaymentId: null, refundedAmount: 0, ...p, id: id('pay'), orderId: o.id }));
    return add(t.order, o);
  });
  use('payment', () => t.order.flatMap((o) => o.payments));
  use('productColour', () => colours);
  for (const model of ['collection', 'category', 'homeSection', 'collectionProduct', 'address']) use(model, () => []);
  db.$queryRaw = async () => [];
  // One at a time, and undone on error, as the real row locks and rollback do.
  let queue = Promise.resolve();
  db.$transaction = (work) => {
    const run = queue.then(async () => {
      if (Array.isArray(work)) return Promise.all(work);
      const before = structuredClone([t.setting, t.coupon, t.order]);
      const stock = colours.map((c) => c.stock);
      try {
        return await work(db);
      } catch (e) {
        [t.setting, t.coupon, t.order] = before;
        colours.forEach((c, i) => (c.stock = stock[i]));
        throw e;
      }
    });
    queue = run.catch(() => {});
    return run;
  };
  return t;
}
