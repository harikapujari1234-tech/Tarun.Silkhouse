import type { prisma } from '../db.ts';

// First frame of each photo sequence, body, border, colour family and swatch.
import { designs, designSlug, views } from '../../../client/src/lib/meenaDesigns.ts';

let stage = 'start';
let failure: {stage:string, code:string} | undefined;
export const catalogueError = () => failure;
export function recordFailure(error: unknown) {
  const code = String((error as {code?:string})?.code);
  failure ??= {stage, code: /^(P[0-9]{4}|ER_[A-Z_]+)$/.test(code) ? code : 'import_failed'};
}

export async function verifyMeena(db: typeof prisma) {
  stage = 'verify';
  const collection = await db.collection.findUnique({ where: { handle: 'meenakari' }, select: { id: true } });
  if (!collection) return false;
  const count = await db.product.count({ where: {
    OR: [{slug: { in: designs.map(designSlug) }}, {id: {in: designs.map(d => 'tsmeena' + d[0])}}],
    isActive: true, colours: { some: {} }, collections: { some: { collectionId: collection.id } }, images: { some: {} },
  } });
  return count === designs.length;
}

export async function installMeena(db: typeof prisma) {
  failure = undefined;
  stage = 'settings';
  // Older demo retries could remove products while leaving the v4 marker behind.
  const key = 'meena_inventory_v6';
  // Retire the three unrelated cards on existing shops without deleting order history.
  const cleanup = 'meena_retire_unrelated_v1';
  if (!await db.setting.findUnique({ where: { key: cleanup } })) {
    await db.product.updateMany({
      where: { id: { in: ['tsmeena81000', 'tsmeena81065', 'tsmeena81225'] }, isActive: true },
      data: { isActive: false },
    });
    await db.setting.upsert({ where: { key: cleanup }, create: { key: cleanup, value: true }, update: {} });
  }
  if (await db.setting.findUnique({ where: { key } })) return;
  stage = 'lookup';
  const existing = await db.product.findMany({
    where: { OR: [{ id: { in: designs.map(d => 'tsmeena' + d[0]) } }, { slug: { in: designs.map(designSlug) } }] },
    select: { id: true, slug: true },
  });
  stage = 'collection';
  const collection = await db.collection.upsert({
    where: { handle: 'meenakari' }, update: {},
    create: { handle: 'meenakari', title: 'Meenakari', accent: '#136259', sortOrder: -7,
      image: '/boutique/meenakari.webp#lx=50,8,1', showInNav: true, isRuleBased: false },
  });
  stage = 'category';
  const category = await db.category.upsert({
    where: { slug: 'meenakari' }, update: {},
    create: { name: 'Meenakari', slug: 'meenakari', kind: 'work', showInNav: false },
  });

  // Each nested write commits one complete listing. A retry skips committed rows.
  let firstError: unknown;
  for (const [index, design] of designs.entries()) {
    const [first, colourName, border, family, hex] = design;
    const id = 'tsmeena' + first;
    const slug = designSlug(design);
    const found = existing.find(p => p.slug === slug || p.id === id);
    stage = slug;
    try {
      if (found) {
        const pair = {collectionId: collection.id, productId: found.id};
        await db.collectionProduct.upsert({ where: {collectionId_productId: pair}, update: {}, create: {...pair, sortOrder:index} });
        continue;
      }
      const name = colourName + ' Meenakari Saree with ' + border + ' Border';
      await db.product.create({ data: {
        id, name, slug,
        description: '<p>A ' + colourName.toLowerCase() + ' body framed by a ' + border.toLowerCase() +
          ' border. Select a photo to zoom in on the weave.</p>',
        fabric: 'Meenakari', work: 'Meenakari', border, occasions: [],
        lengthInfo: 'Please confirm length and blouse details with the store.', blouseIncluded: false,
        price: 400000, mrp: 600000, categoryId: category.id, isActive: true,
        colours: {create: {colourName, family, hex, stock: 5}},
        collections: {create: {collectionId: collection.id, sortOrder: index}},
        images: {create: views(design).map((view, sortOrder) => ({
          url: '/meena/' + (first + sortOrder) + '.webp', alt: name + ' — ' + view,
          tag: sortOrder ? 'DETAIL' as const : 'FLATLAY' as const, sortOrder,
        }))},
      }});
    } catch (error) {
      recordFailure(error);
      firstError ??= error;
    }
  }
  if (firstError) throw firstError;
  if (!await verifyMeena(db)) throw new Error('Incomplete Meenakari catalogue');
  stage = 'marker';
  await db.setting.create({ data: { key, value: { count: designs.length } } });
}

// Printed catalogue links can outlive a slug edit. Resolve only known designs.
export function inventoryKey(slug: string) {
  const design = designs.find(d => designSlug(d) === slug);
  return design ? {id: 'tsmeena' + design[0]} : undefined;
}
