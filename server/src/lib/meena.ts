import type { prisma } from '../db.ts';

// First frame of each verified three-photo sequence, body, border, colour family and swatch.
import { designs } from '../../../client/src/lib/meenaDesigns.ts';

export async function verifyMeena(db: typeof prisma) {
  const collection = await db.collection.findUnique({ where: { handle: 'meenakari' }, select: { id: true } });
  if (!collection) return false;
  const count = await db.product.count({ where: {
    isActive: true, collections: { some: { collectionId: collection.id } }, images: { some: {} },
  } });
  return count > 0;
}

export async function installMeena(db: typeof prisma) {
  const key = 'meena_6717_6785_v1';
  const marker = await db.setting.findUnique({ where: { key } });
  if (marker && await verifyMeena(db)) return;
  const repairKey = 'meena_recovery_v2';
  if (marker && await db.setting.findUnique({ where: { key: repairKey } })) return;
  await db.$transaction(async (tx) => {
    const collection = await tx.collection.upsert({
      where: { handle: 'meenakari' }, update: {},
      create: { handle: 'meenakari', title: 'Meenakari', accent: '#136259', sortOrder: -7,
        image: '/boutique/meenakari.webp#lx=50,8,1', showInNav: true, isRuleBased: false },
    });
    // Keep the marker atomic with the catalogue so retries never reset admin edits.
    await tx.setting.create({ data: { key: marker ? repairKey : key, value: { count: designs.length } } });
    const category = await tx.category.upsert({
      where: { slug: 'meenakari' }, update: {},
      create: { name: 'Meenakari', slug: 'meenakari', kind: 'work', showInNav: false },
    });
    // Bulk writes keep the transaction short even on a remote database.
    const rows = designs.map(([first, colourName, border, family, hex], index) => {
      const productId = 'tsmeena' + first;
      const name = colourName + ' Meenakari Saree with ' + border + ' Border';
      return { product: { id: productId,
        name, slug: 'meenakari-' + colourName.toLowerCase().replaceAll(' ', '-') + '-' + first,
        description: '<p>A ' + colourName.toLowerCase() + ' body framed by a ' + border.toLowerCase() +
          ' border. View the gallery for the pallu and a closer look at the pattern.</p>',
        fabric: 'Meenakari', work: 'Meenakari', border, occasions: [],
        lengthInfo: 'Please confirm length and blouse details with the store.', blouseIncluded: false,
        price: 400000, mrp: 400000, categoryId: category.id, isActive: true,
      }, colour: { productId, colourName, family, hex, stock: 5 },
        link: { productId, collectionId: collection.id, sortOrder: index },
        images: ['Full saree', 'Pallu', 'Unfolded detail'].map((view, sortOrder) => ({
          productId, url: '/meena/' + (first + sortOrder) + '.webp', alt: name + ' — ' + view,
          tag: sortOrder ? 'DETAIL' as const : 'FLATLAY' as const, sortOrder,
        })),
      };
    });
    const existing = await tx.product.findMany({
      where: { OR: [{ id: { in: rows.map(r => r.product.id) } }, { slug: { in: rows.map(r => r.product.slug) } }] },
      select: { id: true, slug: true },
    });
    const fresh = rows.filter(r => !existing.some(p => p.id === r.product.id || p.slug === r.product.slug));
    if (fresh.length) {
      await tx.product.createMany({ data: fresh.map(r => r.product) });
      await tx.productColour.createMany({ data: fresh.map(r => r.colour) });
      await tx.productImage.createMany({ data: fresh.flatMap(r => r.images) });
    }
    await tx.collectionProduct.createMany({ skipDuplicates: true, data: rows.map(r => ({
      ...r.link, productId: existing.find(p => p.slug === r.product.slug)?.id ?? r.product.id,
    })) });
  }, { timeout: 60000 });
}
