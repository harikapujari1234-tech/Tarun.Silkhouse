import type { prisma } from '../db.ts';

// First frame of each verified three-photo sequence, body, border, colour family and swatch.
export const designs = [
  [6717, 'Tangerine', 'Rose Pink', 'orange', '#D46418'],
  [6720, 'Seafoam', 'Coral Red', 'green', '#78B8A8'],
  [6723, 'Petal Pink', 'Peacock Blue', 'pink', '#DC9499'],
  [6726, 'Ocean Blue', 'Indigo', 'blue', '#38879F'],
  [6729, 'Aqua', 'Aubergine', 'blue', '#77B0B2'],
  [6732, 'Ivory', 'Burnt Orange', 'cream', '#E6D7B4'],
  [6735, 'Ruby Red', 'Lilac', 'red', '#B8252F'],
  [6738, 'Forest Green', 'Antique Gold', 'green', '#214E41'],
  [6741, 'Pistachio', 'Blush Pink', 'green', '#BBCE63'],
  [6744, 'Scarlet', 'Peach Pink', 'red', '#C72E32'],
  [6747, 'Dusty Rose', 'Deep Violet', 'pink', '#CA9188'],
  [6750, 'Sky Blue', 'Magenta', 'blue', '#73C1D4'],
  [6753, 'Mint Green', 'Rust Red', 'green', '#75B59E'],
  [6756, 'Flame Orange', 'Copper', 'orange', '#D25D22'],
  [6759, 'Vermilion', 'Champagne', 'red', '#D52E22'],
  [6762, 'Marigold', 'Pearl Pink', 'orange', '#ED8619'],
  [6765, 'Jade Green', 'Pale Gold', 'green', '#45A88F'],
  [6768, 'Powder Blue', 'Crimson', 'blue', '#80B7C6'],
  [6771, 'Rose Red', 'Mauve', 'red', '#BC384B'],
  [6774, 'Turquoise', 'Pastel Pink', 'blue', '#249E9D'],
  [6777, 'Royal Purple', 'Bronze', 'purple', '#572687'],
  [6780, 'Garnet Red', 'Copper Gold', 'red', '#A5242A'],
  [6783, 'Saffron', 'Soft Gold', 'orange', '#E27B1C'],
] as const;

export async function installMeena(db: typeof prisma) {
  const key = 'meena_6717_6785_v1';
  if (await db.setting.findUnique({ where: { key } })) return;
  await db.$transaction(async (tx) => {
    const collection = await tx.collection.upsert({
      where: { handle: 'meenakari' }, update: {},
      create: { handle: 'meenakari', title: 'Meenakari', accent: '#136259', sortOrder: -7,
        image: '/boutique/meenakari.webp#lx=50,8,1', showInNav: true, isRuleBased: false },
    });
    // Keep the marker atomic with the catalogue so retries never reset admin edits.
    await tx.setting.create({ data: { key, value: { count: designs.length } } });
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
    await tx.product.createMany({ data: rows.map(r => r.product) });
    await tx.productColour.createMany({ data: rows.map(r => r.colour) });
    await tx.productImage.createMany({ data: rows.flatMap(r => r.images) });
    await tx.collectionProduct.createMany({ data: rows.map(r => r.link) });
  }, { timeout: 60000 });
}
