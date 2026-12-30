import { storePage } from '../lib/store-pages.ts';
import {firebaseStatus} from '../lib/auth.ts';
import { inventoryKey } from '../lib/meena.ts';
import { Router } from 'express';
import { z } from 'zod';
import { Prisma, prisma } from '../db.ts';
import { ah, notFound, parse } from '../lib/errors.ts';
import { cardInclude, productInclude, toCard, toProduct } from '../lib/serialize.ts';
import { getSettings } from '../lib/settings.ts';
import { devAuthBypass, env } from '../env.ts';
import { razorpayEnabled, razorpayKeyId } from '../lib/razorpay.ts';
import { expandColourFilter, searchProductIds } from '../lib/search.ts';

export const catalog = Router();

const csv = z
  .string()
  .optional()
  .transform((v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []));

const listQuery = z.object({
  q: z.string().trim().max(80).optional(),
  collection: z.string().max(80).optional(),
  category: z.string().max(80).optional(),
  fabric: csv,
  occasion: csv,
  sale: z.enum(['1']).optional(),
  colour: csv,
  work: csv,
  min: z.coerce.number().int().min(0).optional(), // rupees
  max: z.coerce.number().int().min(0).optional(),
  blouse: z.enum(['1']).optional(),
  inStock: z.enum(['1']).optional(),
  sort: z.enum(['new', 'price-asc', 'price-desc', 'popular', 'featured']).default('featured'),
  page: z.coerce.number().int().min(1).max(200).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
});

function launched(c:{rules:unknown}){
 const date=(c.rules as {launch?:string}|null)?.launch;
 return !date||Date.parse(date)<=Date.now();
}
function featured(c:{rules:unknown}){return Number(!!(c.rules as {featured?:boolean}|null)?.featured)}
catalog.get('/best-sellers',ah(async(_req,res)=>{
 const sales=await prisma.orderItem.groupBy({by:['productId'],where:{productId:{not:null},order:{status:{in:['PLACED','PACKED','SHIPPED','DELIVERED']}}},_sum:{qty:true},orderBy:{_sum:{qty:'desc'}},take:50});
 const ids=sales.map(v=>v.productId!);
 const rows=await prisma.product.findMany({where:{id:{in:ids},isActive:true,colours:{some:{stock:{gt:0}}}},include:cardInclude});
 res.json({items:rows.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id)).slice(0,8).map(toCard)});
}));
async function collectionWhere(handle: string): Promise<Prisma.ProductWhereInput | null> {
  const c = await prisma.collection.findUnique({ where: { handle } });
  if (!c||!launched(c)) return null;
  if (!c.isRuleBased) return { collections: { some: { collectionId: c.id } } };
  const r = (c.rules ?? {}) as { fabric?: string[]; occasion?: string[]; maxPrice?: number; minPrice?: number; work?: string[] };
  const and: Prisma.ProductWhereInput[] = [];
  if (r.fabric?.length) and.push({ fabric: { in: r.fabric } });
  if (r.work?.length) and.push({ work: { in: r.work } });
  if (r.occasion?.length) and.push({ OR: r.occasion.map((o) => ({ occasions: { array_contains: [o] } })) });
  if (r.maxPrice) and.push({ price: { lte: r.maxPrice } });
  if (r.minPrice) and.push({ price: { gte: r.minPrice } });
  return { AND: and };
}

catalog.get(
  '/products',
  ah(async (req, res) => {
    const q = parse(listQuery, req.query);
    const and: Prisma.ProductWhereInput[] = [{ isActive: true }];
    if (q.collection) {
      const w = await collectionWhere(q.collection);
      if (!w) throw notFound('Collection not found');
      and.push(w);
    }
    if (q.sale) and.push({ price: { lt: prisma.product.fields.mrp } });
    if (q.category) and.push({ category: { slug: q.category } });
    let scoreMap: Map<string, number> | null = null;
    if (q.q) {
      const matches = await searchProductIds(q.q);
      if (matches !== null) {
        if (!matches.length) {
          return res.json({ items: [], total: 0, page: q.page, pages: 0 });
        }
        scoreMap = new Map(matches.map((m) => [m.id, m.score]));
        and.push({ id: { in: matches.map((m) => m.id) } });
      }
    }
    if (q.fabric.length) and.push({ fabric: { in: q.fabric } });
    if (q.work.length) and.push({ work: { in: q.work } });
    if (q.occasion.length) and.push({ OR: q.occasion.map((o) => ({ occasions: { array_contains: [o] } })) });
    if (q.colour.length) and.push({ colours: { some: { family: { in: expandColourFilter(q.colour) } } } });
    if (q.min !== undefined) and.push({ price: { gte: q.min * 100 } });
    if (q.max !== undefined) and.push({ price: { lte: q.max * 100 } });
    if (q.blouse) and.push({ blouseIncluded: true });
    if (q.inStock) and.push({ colours: { some: { stock: { gt: 0 } } } });

    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      q.sort === 'new'
        ? [{ createdAt: 'desc' }]
        : q.sort === 'price-asc'
          ? [{ price: 'asc' }]
          : q.sort === 'price-desc'
            ? [{ price: 'desc' }]
            : q.sort === 'popular'
              ? [{ popularity: 'desc' }]
              : [{ isPinned: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }];

    const where = { AND: and };
    if (scoreMap && q.sort === 'featured') {
      const allRows = await prisma.product.findMany({ where, orderBy, include: cardInclude });
      allRows.sort((a, b) => (scoreMap!.get(b.id) ?? 0) - (scoreMap!.get(a.id) ?? 0));
      const total = allRows.length;
      const start = (q.page - 1) * q.limit;
      const paged = allRows.slice(start, start + q.limit);
      return res.json({ items: paged.map(toCard), total, page: q.page, pages: Math.ceil(total / q.limit) });
    }
    const [total, rows] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({ where, orderBy, include: cardInclude, skip: (q.page - 1) * q.limit, take: q.limit }),
    ]);
    res.json({ items: rows.map(toCard), total, page: q.page, pages: Math.ceil(total / q.limit) });
  }),
);

/** Facet values for the filter sheet. */
catalog.get(
  '/facets',
  ah(async (_req, res) => {
    const [fabrics, works, colours, price] = await Promise.all([
      prisma.product.groupBy({ by: ['fabric'], where: { isActive: true }, _count: true }),
      prisma.product.groupBy({ by: ['work'], where: { isActive: true, work: { not: null } }, _count: true }),
      prisma.productColour.groupBy({ by: ['family'], where: { family: { not: null }, product: { isActive: true } }, _count: true }),
      prisma.product.aggregate({ where: { isActive: true }, _min: { price: true }, _max: { price: true } }),
    ]);
    res.json({
      fabrics: fabrics.map((f) => ({ value: f.fabric, count: f._count })),
      works: works.map((w) => ({ value: w.work, count: w._count })),
      colours: colours.map((c) => ({ value: c.family, count: c._count })),
      occasions: ['wedding', 'festive', 'office', 'party', 'everyday', 'gifting'],
      price: { min: Math.floor((price._min.price ?? 0) / 100), max: Math.ceil((price._max.price ?? 0) / 100) },
    });
  }),
);

catalog.get(
  '/products/by-ids',
  ah(async (req, res) => {
    const ids = parse(z.object({ ids: csv }), req.query).ids.slice(0, 48);
    if (!ids.length) return res.json({ items: [] });
    const rows = await prisma.product.findMany({ where: { id: { in: ids }, isActive: true }, include: cardInclude });
    const map = new Map(rows.map((r) => [r.id, r]));
    res.json({ items: ids.map((id) => map.get(id)).filter(Boolean).map((r) => toCard(r!)) });
  }),
);

// Purchases need live variant rows, independent of reviews and recommendations.
catalog.get('/inventory/:slug', ah(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const slug = String(req.params.slug);
  const select = {
    id: true, slug: true, name: true, price: true, isActive: true,
    colours: { select: { id:true, colourName:true, priceDelta:true, stock:true }, orderBy:{ sortOrder:'asc' as const } },
    images: { select: { url:true, colourId:true }, orderBy:{ sortOrder:'asc' as const } },
  };
  const key = inventoryKey(slug);
  const p = await prisma.product.findUnique({ where:{ slug }, select })
    ?? (key && await prisma.product.findUnique({ where:key, select }));
  if (!p?.isActive) throw notFound('This saree is not available');
  res.json({ product: {
    id:p.id, slug:p.slug, name:p.name, price:p.price, images:p.images,
    soldOut: !p.colours.some(c => c.stock > 0),
    colours:p.colours.map(c => ({id:c.id, name:c.colourName, priceDelta:c.priceDelta, inStock:c.stock > 0})),
  } });
}));

catalog.get(
  '/products/:slug',
  ah(async (req, res) => {
    const p = await prisma.product.findUnique({ where: { slug: req.params.slug }, include: productInclude });
    if (!p || (!p.isActive && !req.user?.isAdmin)) throw notFound('This saree is not available');
    const [related, sameOccasion, reviews, agg] = await Promise.all([
      prisma.product.findMany({
        where: { isActive: true, id: { not: p.id }, fabric: p.fabric },
        include: cardInclude,
        take: 8,
        orderBy: { popularity: 'desc' },
      }),
      prisma.product.findMany({
        where: { isActive: true, id: { not: p.id }, fabric: { not: p.fabric } },
        include: cardInclude,
        take: 4,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.review.findMany({
        where: { productId: p.id, status: 'APPROVED' },
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: { user: { select: { name: true } } },
      }),
      prisma.review.aggregate({ where: { productId: p.id, status: 'APPROVED' }, _avg: { rating: true }, _count: true }),
    ]);
    void prisma.product.update({ where: { id: p.id }, data: { popularity: { increment: 1 } } }).catch(() => {});
    res.json({
      product: {...toProduct(p),specs:await (async()=>{
        const raw=(await prisma.setting.findUnique({where:{key:'spec:'+p.id}}))?.value as Record<string,string>|null;
        if(!raw)return {};
        const {width,weight,zari,blouseLength,badge,video}=raw;
        return {width,weight,zari,blouseLength,badge,video};
      })()},
      related: related.map(toCard),
      completeTheLook: sameOccasion.map(toCard),
      reviews: reviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        title: r.title,
        body: r.body,
        photos: (r.photos as string[] | null) ?? [],
        name: r.user.name?.split(' ')[0] ?? 'Customer',
        createdAt: r.createdAt,
      })),
      rating: { avg: agg._avg.rating ? Math.round(agg._avg.rating * 10) / 10 : null, count: agg._count },
    });
  }),
);

catalog.get(
  '/search/suggest',
  ah(async (req, res) => {
    const { q } = parse(z.object({ q: z.string().trim().min(1).max(60) }), req.query);
    const [matches, collections] = await Promise.all([
      searchProductIds(q),
      prisma.collection.findMany({ where: { title: { contains: q } }, take: 3 }),
    ]);
    let products: { slug: string; name: string; price: number; fabric: string; images: { url: string }[] }[] = [];
    if (matches === null) {
      products = await prisma.product.findMany({
        where: { isActive: true },
        include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } },
        take: 6,
        orderBy: { popularity: 'desc' },
      });
    } else if (matches.length) {
      const topIds = matches.slice(0, 6).map((m) => m.id);
      const rows = await prisma.product.findMany({
        where: { id: { in: topIds }, isActive: true },
        include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } },
      });
      const byId = new Map(rows.map((r) => [r.id, r]));
      products = topIds.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r);
    }
    res.json({
      products: products.map((p) => ({ slug: p.slug, name: p.name, price: p.price, fabric: p.fabric, image: p.images[0]?.url ?? null })),
      collections: collections.filter(launched).sort((a,b)=>featured(b)-featured(a)).map((c) => ({ handle: c.handle, title: c.title })),
    });
  }),
);

catalog.get(
  '/collections',
  ah(async (_req, res) => {
    const rows = await prisma.collection.findMany({ orderBy: { sortOrder: 'asc' } });
    res.json({ items: rows.filter(launched).map((c) => ({ handle: c.handle, title: c.title, image: c.image, accent: c.accent, isEditorial: c.isEditorial, showInNav: c.showInNav, description: c.description })) });
  }),
);

catalog.get(
  '/collections/:handle',
  ah(async (req, res) => {
    const c = await prisma.collection.findUnique({ where: { handle: req.params.handle } });
    if (!c||!launched(c)) throw notFound('Collection not found');
    res.json({ collection: { handle: c.handle, title: c.title, description: c.description, image: c.image, accent: c.accent, isEditorial: c.isEditorial } });
  }),
);

catalog.get(
  '/pages/:slug',
  ah(async (req, res) => {
    const p = await storePage(req.params.slug);
    if (!p) throw notFound('Page not found');
    res.json({ page: { slug: p.slug, title: p.title, body: p.body, seoTitle: p.seoTitle, updatedAt: 'updatedAt' in p ? p.updatedAt : null } });
  }),
);

/** Everything the shell needs in one request: store info, menu, homepage blocks. */
catalog.get(
  '/bootstrap',
  ah(async (_req, res) => {
    const [settings, collections, categories, sections] = await Promise.all([
      getSettings(),
      prisma.collection.findMany({ where: { showInNav: true }, orderBy: { sortOrder: 'asc' } }),
      prisma.category.findMany({ where: { showInNav: true }, orderBy: { sortOrder: 'asc' } }),
      prisma.homeSection.findMany({ where: { isVisible: true }, orderBy: { sortOrder: 'asc' } }),
    ]);
    res.set('Cache-Control', 'no-cache');
    res.json({
      store: settings.store,
      shipping: { freeShippingAbove: settings.shipping.useZones?settings.shipping.freeShippingAbove:0, giftWrapPrice: settings.shipping.giftWrapPrice },
      cod: { enabled: settings.cod.enabled, fee: settings.cod.fee, advancePercent:settings.cod.advancePercent },
      collections: collections.filter(launched).sort((a,b)=>featured(b)-featured(a)).map((c) => ({ id:c.id, handle: c.handle, title: c.title, image: c.image, accent: c.accent, isEditorial: c.isEditorial })),
      categories: categories.map((c) => ({ slug: c.slug, name: c.name, kind: c.kind, image: c.image })),
      home: sections.map((s) => ({ id: s.id, type: s.type, title: s.title, data: s.data })),
      // Public web config (safe to expose). Lets you change Firebase/Razorpay keys without rebuilding.
      pushKey: env.FIREBASE_VAPID_PUBLIC_KEY,
      firebase: firebaseStatus === 'initialized' && env.FIREBASE_WEB_API_KEY
        ? { apiKey: env.FIREBASE_WEB_API_KEY, authDomain: env.FIREBASE_AUTH_DOMAIN, projectId: env.FIREBASE_PROJECT_ID, appId: env.FIREBASE_APP_ID, messagingSenderId: env.FIREBASE_MESSAGING_SENDER_ID }
        : null,
      razorpayKeyId: razorpayEnabled() ? razorpayKeyId() : null,
      devAuth: devAuthBypass,
    });
  }),
);

catalog.get('/reviews', ah(async (_req, res) => {
  const reviews = await prisma.review.findMany({
    where: { status: 'APPROVED', product: { isActive: true } },
    orderBy: { createdAt: 'desc' },
    take: 30,
    select: {
      title: true,
      body: true,
      rating: true,
      photos: true,
      createdAt: true,
      product: { select: { name: true, slug: true } },
      user: { select: { name: true } },
    },
  });
  res.json({
    items: reviews.map(({ product, user, photos, ...review }) => ({
      ...review,
      ...product,
      customerName: user.name?.split(' ')[0] ?? 'Customer',
      photos: (photos as string[] | null) ?? [],
    })),
  });
}));

import {activeBanners} from '../lib/banners.ts';
import {getPublicTrending} from '../lib/trending.ts';
import {adjustInstagramLike, getPublicInstagram} from '../lib/instagram.ts';
catalog.get('/banners',ah(async(_req,res)=>{
 res.set('Cache-Control','no-store');
 res.json({items:await activeBanners()});
}));
catalog.get('/trending',ah(async(_req,res)=>{
 res.set('Cache-Control','no-store');
 res.json(await getPublicTrending());
}));
catalog.get('/instagram',ah(async(_req,res)=>{
 res.set('Cache-Control','no-store');
 res.json(await getPublicInstagram());
}));
catalog.post('/instagram/:id/like',ah(async(req,res)=>{
 const b=parse(z.object({action:z.enum(['like','unlike']).default('like')}),req.body??{});
 const result=await adjustInstagramLike(req.params.id,b.action==='like'?1:-1);
 if(!result) throw notFound('Post not found');
 res.json(result);
}));
