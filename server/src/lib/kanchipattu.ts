import type { prisma } from '../db.ts';

// Ordered by three-photo set, with body, border, colour family and swatch.
const designs = [
  ['Orchid Pink', 'Aubergine Gold', 'pink', '#BD7298'],
  ['Dusty Rose', 'Silver Pink', 'pink', '#AC757F'],
  ['Rose Pink', 'Gold', 'pink', '#CF7585'],
  ['Peach Rose', 'Antique Gold', 'pink', '#D08A74'],
  ['Vintage Lilac', 'Sage Green', 'purple', '#AD869F'],
  ['Seafoam', 'Royal Purple', 'green', '#8FC1AA'],
  ['Copper Rose', 'Burnished Gold', 'orange', '#B7644B'],
  ['Copper Orange', 'Plum', 'orange', '#B96745'],
  ['Mauve', 'Rose Gold', 'purple', '#986F82'],
  ['Crimson', 'Champagne Gold', 'red', '#AC2933'],
  ['Blush Pink', 'Silver', 'pink', '#DEA3BC'],
  ['Peach Gold', 'Rust Red', 'orange', '#DB9668'],
  ['Chocolate', 'Gold', 'brown', '#492726'],
  ['Rust Red', 'Copper Gold', 'red', '#BD472A'],
  ['Pearl Ivory', 'Mustard Gold', 'cream', '#E3DAC3'],
  ['Burnt Orange', 'Ruby Red', 'orange', '#C25E29'],
  ['Coral Rose', 'Pink Gold', 'pink', '#D67C70'],
  ['Turquoise', 'Pale Gold', 'blue', '#34B8BC'],
  ['Copper Brown', 'Maroon', 'brown', '#995839'],
  ['Royal Blue', 'Silver', 'blue', '#2939AE'],
  ['Mulberry', 'Silver Pink', 'purple', '#88366F'],
  ['Grape Purple', 'Antique Gold', 'purple', '#69335C'],
  ['Violet Floral', 'Gold', 'purple', '#77327F'],
  ['Wine Brown', 'Bronze', 'brown', '#7E4645'],
  ['Ruby Red', 'Soft Pink', 'red', '#B32332'],
  ['Indigo', 'Silver', 'blue', '#47418B'],
  ['Vermilion', 'Copper Gold', 'red', '#CE451D'],
  ['Slate Blue', 'Teal Green', 'blue', '#667996'],
  ['Garnet', 'Blush Pink', 'red', '#932F39'],
  ['Copper', 'Berry Pink', 'orange', '#AB5B31'],
  ['Midnight Blue', 'Antique Gold', 'blue', '#39396B'],
  ['Scarlet Floral', 'Pink', 'red', '#B5262D'],
  ['Charcoal Navy', 'Silver', 'blue', '#323449'],
  ['Coral Red', 'Gold', 'red', '#DD4740'],
  ['Fuchsia', 'Rose Silver', 'pink', '#B92177'],
  ['Brick Red', 'Copper', 'red', '#AA391D'],
  ['Tangerine', 'Burnt Orange', 'orange', '#DC591F'],
  ['Vanilla Cream', 'Maroon Gold', 'cream', '#F4E8CB'],
  ['Powder Pink', 'Deep Purple', 'pink', '#EBC0BB'],
  ['Mustard Gold', 'Magenta', 'yellow', '#CB8C38'],
  ['Sky Blue', 'Silver Blue', 'blue', '#46A8D6'],
  ['Ruby Floral', 'Champagne', 'red', '#A3233B'],
  ['Salmon Pink', 'Rust Brown', 'pink', '#DD9580'],
  ['Sapphire', 'Rose Pink', 'blue', '#34339D'],
  ['Terracotta', 'Silver Beige', 'red', '#A45143'],
  ['Cobalt Floral', 'Blush Pink', 'blue', '#2929B2'],
  ['Plum', 'Lavender Gold', 'purple', '#713A82'],
  ['Amber Orange', 'Crimson', 'orange', '#D8772A'],
  ['Espresso', 'Ruby Gold', 'brown', '#532D24'],
  ['Apricot Gold', 'Copper', 'orange', '#D68540'],
  ['Honey Gold', 'Deep Gold', 'yellow', '#D69838'],
  ['Raspberry', 'Wine Gold', 'pink', '#BE2752'],
  ['Lime Green', 'Red Gold', 'green', '#A5BB37'],
  ['Sapphire Blue', 'Silver Lilac', 'blue', '#182AAB'],
] as const;

// These three designs already have stock and variants in Meenakari.
const shared = new Map([[6, 'tsmeena81075'], [21, 'tsmeena81230'], [36, 'tsmeena81360']]);

export async function installKanchipattu(db: typeof prisma) {
  const key = 'kanchipattu_photos_v1';
  if (await db.setting.findUnique({where:{key}})) return;
  const handle = 'kanchipattu';
  const collection = await db.collection.upsert({
    where: {handle}, update: {},
    create: {handle, title:'Kanchipattu', accent:'#90244A', sortOrder:-6, showInNav:true, isRuleBased:false},
  });
  const category = await db.category.upsert({
    where: {slug:handle}, update: {},
    create: {slug:handle, name:'Kanchipattu', kind:'fabric', showInNav:false},
  });
  for (const [sortOrder, [colourName,border,family,hex]] of designs.entries()) {
    const first = sortOrder * 3;
    const existing = shared.get(first);
    const id = existing ?? 'tskanchi' + String(first).padStart(3,'0');
    const pair = {productId:id, collectionId:collection.id};
    if (!existing) {
      const name = colourName + ' Kanchipattu Saree – ' + border + ' Border';
      const slug = 'kanchipattu-' + colourName.toLowerCase().replaceAll(' ','-') + '-' + first;
      const photos = first === 0 ? [2,0,1] : [first,first+1,first+2];
      await db.product.upsert({
        where: {id}, update: {},
        create: {
          id, slug, name, fabric:'Kanchipattu', border, occasions:[], categoryId:category.id,
          description:'<p>A ' + colourName.toLowerCase() + ' body with a ' + border.toLowerCase() + ' border. Select a photograph to see the weave up close.</p>',
          blouseIncluded:false, lengthInfo:'Please confirm length and blouse details with the store.',
          price:400000, mrp:600000, isActive:true,
          colours:{create:{colourName,family,hex,stock:5}},
          images:{create:photos.map((n,i)=>({
            url:'/kanchipattu/'+n+'.webp', alt:name+' — '+['Body','Pallu','Unfolded detail'][i],
            sortOrder:i, tag:i ? 'DETAIL' as const : 'FLATLAY' as const,
          }))},
          collections:{create:{collectionId:collection.id,sortOrder}},
        },
      });
      continue;
    }
    if (first === 6) {
      // A fresh Meenakari import already includes both views. Upgrade older installations once.
      const images = await db.productImage.findMany({where:{productId:id},select:{url:true}});
      for (const i of [1,2]) {
        const url = '/meena/'+(81075+i)+'.webp';
        if (images.some(image=>image.url.split('#')[0]===url)) continue;
        const imageId = 'kanchiRoseView'+i;
        await db.productImage.upsert({where:{id:imageId},update:{},create:{
          id:imageId, productId:id, url, sortOrder:i, tag:'DETAIL',
          alt:'Rose Pink Saree — '+(i===1?'Pallu':'Unfolded detail'),
        }});
      }
    }
    await db.collectionProduct.upsert({
      where:{collectionId_productId:pair},update:{},create:{...pair,sortOrder},
    });
  }
  await db.setting.upsert({where:{key},update:{},create:{key,value:{count:designs.length}}});
}
