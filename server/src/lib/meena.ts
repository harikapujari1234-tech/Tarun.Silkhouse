import type { prisma } from '../db.ts';

// First frame of each photo sequence, body, border, colour family and swatch.
import { designs, designSlug, photosFor } from '../../../client/src/lib/meenaDesigns.ts';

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
  const key = 'meena_inventory_v8';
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
  const upgradingV7 = await db.setting.findUnique({where:{key:'meena_inventory_v7'}});
  stage = 'lookup';
  const existing = await db.product.findMany({
    where: { OR: [{ id: { in: designs.map(d => 'tsmeena' + d[0]) } }, { slug: { in: designs.map(designSlug) } }] },
    select: { id: true, slug: true, name:true, border:true, description:true, images:{select:{id:true,url:true}} },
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
    if (upgradingV7 && first < 87602) continue;
    const id = 'tsmeena' + first;
    const slug = designSlug(design);
    const found = existing.find(p => p.slug === slug || p.id === id);
    stage = slug;
    try {
      const name = colourName + ' Meenakari Saree with ' + border + ' Border';
      const description = '<p>A ' + colourName.toLowerCase() + ' body framed by a ' + border.toLowerCase() +
          ' border. Select a photo to zoom in on the weave.</p>';
      const images = photosFor(design).map(({url,label},sortOrder)=>({
        url, alt: name + ' — ' + label, sortOrder,
        tag: sortOrder ? 'DETAIL' as const : 'FLATLAY' as const,
      }));
      if (found) {
        const previous = previousCards[first];
        if (previous && found.id === id && found.images) {
          // Reuse the original slots. Only update unmodified catalogue photos,
          // leaving admin uploads, pricing, stock, variant IDs and orders intact.
          const previousUrls = Array.from({length:previous.count},(_,i)=>'/meena/'+(first+i)+'.webp');
          const slots = previousUrls.map(url=>found.images.find(image=>image.url===url));
          if (slots.every(Boolean) && !found.images.some(image=>image.url.startsWith('/meena/82'))) {
            const originalName = previous.body+' Meenakari Saree with '+previous.border+' Border';
            const originalDescription = '<p>A '+previous.body.toLowerCase()+' body framed by a '+previous.border.toLowerCase()+' border. Select a photo to zoom in on the weave.</p>';
            await db.product.update({where:{id},data:{
              ...(found.name===originalName ? {name} : {}),
              ...(found.description===originalDescription ? {description} : {}),
              ...(found.border===previous.border ? {border} : {}),
              colours:{updateMany:{where:{colourName:previous.body,hex:previous.hex},data:{colourName,family,hex}}},
              images:{
                update:slots.map((slot,i)=>({where:{id:slot!.id},data:images[i]})),
                create:images.slice(slots.length),
              },
            }});
          }
        }

        const pair = {collectionId: collection.id, productId: found.id};
        await db.collectionProduct.upsert({ where: {collectionId_productId: pair}, update: {}, create: {...pair, sortOrder:index} });
        continue;
      }
      await db.product.create({ data: {
        id, name, slug,
        description,
        fabric: 'Meenakari', work: 'Meenakari', border, occasions: [],
        lengthInfo: 'Please confirm length and blouse details with the store.', blouseIncluded: false,
        price: 400000, mrp: 600000, categoryId: category.id, isActive: true,
        colours: {create: {colourName, family, hex, stock: 5}},
        collections: {create: {collectionId: collection.id, sortOrder: index}},
        images: {create: images},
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

// Original MEENA1 data used solely to recognise untouched listings.
const previousCards: Record<number,{body:string; border:string; hex:string; count:number}> = {
  81005: {"body": "Champagne", "border": "Crimson", "hex": "#E3CA89", "count": 2},
  81025: {"body": "Sage Green", "border": "Copper", "hex": "#859579", "count": 2},
  81035: {"body": "Coral Pink", "border": "Burnt Orange", "hex": "#DA8A75", "count": 2},
  81060: {"body": "Salmon Pink", "border": "Teal", "hex": "#E28882", "count": 1},
  81080: {"body": "Blush Pink", "border": "Plum", "hex": "#D78E9A", "count": 1},
  81085: {"body": "Peach Rose", "border": "Mint", "hex": "#DB9584", "count": 2},
  81095: {"body": "Marigold", "border": "Pink", "hex": "#E1B027", "count": 2},
  81105: {"body": "Copper Rose", "border": "Floral Red", "hex": "#B67158", "count": 2},
  81130: {"body": "Cream Gold", "border": "Rust", "hex": "#DEC790", "count": 2},
  81140: {"body": "Pastel Mosaic", "border": "Wine", "hex": "#D4AC92", "count": 2},
  81150: {"body": "Wine Rose", "border": "Maroon", "hex": "#B5696A", "count": 1},
  81155: {"body": "Peach", "border": "Ruby", "hex": "#D99786", "count": 1},
  81165: {"body": "Orange", "border": "Pink", "hex": "#E36A22", "count": 2},
  81170: {"body": "Sky Blue", "border": "Indigo", "hex": "#76BCCA", "count": 2},
  81215: {"body": "Pale Gold", "border": "Pink", "hex": "#CEB386", "count": 2},
  81230: {"body": "Copper Orange", "border": "Plum", "hex": "#B96745", "count": 2},
  81255: {"body": "Lemon Gold", "border": "Mauve", "hex": "#DAB341", "count": 2},
  81265: {"body": "Amber", "border": "Red", "hex": "#C77D30", "count": 2},
  81290: {"body": "Sunflower Yellow", "border": "Maroon", "hex": "#E7B12D", "count": 1},
  81295: {"body": "Multicolour", "border": "Plum", "hex": "#D6A49B", "count": 1},
  81300: {"body": "Sand Beige", "border": "Burgundy", "hex": "#C7A473", "count": 1},
  81305: {"body": "Aqua Blue", "border": "Violet", "hex": "#6CBAC6", "count": 2},
  81330: {"body": "Gold", "border": "Purple", "hex": "#CC9933", "count": 2},
  81340: {"body": "Sea Green", "border": "Pink", "hex": "#78A694", "count": 2},
  81350: {"body": "Aqua Mist", "border": "Ruby", "hex": "#77AAA9", "count": 2},
  81360: {"body": "Chocolate", "border": "Gold", "hex": "#492726", "count": 1},
  81365: {"body": "Pale Pink", "border": "Red", "hex": "#E59D9E", "count": 1},
  81370: {"body": "Vermilion", "border": "Gold", "hex": "#B72A1E", "count": 2},
  81375: {"body": "Taupe", "border": "Rose", "hex": "#A5927D", "count": 1},
  81400: {"body": "Powder Blue", "border": "Pink", "hex": "#A2C0C0", "count": 2},
  81410: {"body": "Buttercream", "border": "Maroon", "hex": "#E1CA95", "count": 2},
  81420: {"body": "Warm Ivory", "border": "Orange", "hex": "#EAD196", "count": 2},
  81430: {"body": "Mauve Gold", "border": "Plum", "hex": "#A37575", "count": 1},
  81435: {"body": "Mint Green", "border": "Aubergine", "hex": "#8EC7B8", "count": 2},
  81445: {"body": "Champagne Gold", "border": "Maroon", "hex": "#D6BC88", "count": 2},
  81470: {"body": "Royal Violet", "border": "Mint", "hex": "#542767", "count": 1},
  81475: {"body": "Peach Gold", "border": "Red", "hex": "#E1AC90", "count": 2},
  81485: {"body": "Baby Pink", "border": "Gold", "hex": "#F4A0A7", "count": 2},
  81495: {"body": "Deep Purple", "border": "Pink", "hex": "#612565", "count": 2},
  81505: {"body": "Antique Gold", "border": "Purple", "hex": "#B69961", "count": 2},
  81530: {"body": "Dusty Peach", "border": "Pink", "hex": "#CB8979", "count": 2},
  81540: {"body": "Rust Rose", "border": "Red", "hex": "#B46350", "count": 1},
  81545: {"body": "Cobalt Blue", "border": "Gold", "hex": "#292B8F", "count": 2},
  81555: {"body": "Deep Plum", "border": "Bronze", "hex": "#733D54", "count": 1},
  81560: {"body": "Turquoise Green", "border": "Plum", "hex": "#40B8A7", "count": 2},
  81570: {"body": "Floral Blush", "border": "Red", "hex": "#DCB5A1", "count": 2},
  81580: {"body": "Pale Mint", "border": "Purple", "hex": "#98BBAA", "count": 2},
  81590: {"body": "Rose Pink", "border": "Blue", "hex": "#D97985", "count": 2},
  81600: {"body": "Violet", "border": "Turquoise", "hex": "#652777", "count": 3},
  81605: {"body": "Charcoal", "border": "Coral", "hex": "#434D4C", "count": 2},
  81625: {"body": "Lavender", "border": "Royal Blue", "hex": "#B296B2", "count": 1},
  81630: {"body": "Ochre Gold", "border": "Ruby", "hex": "#C3923A", "count": 2},
  81640: {"body": "Crimson Red", "border": "Gold", "hex": "#A81C27", "count": 2},
};
