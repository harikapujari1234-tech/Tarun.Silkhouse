import type { prisma } from '../db.ts';
import { banners } from './banners.ts';

const title = 'Vintage Kanchipattu';
const handle = 'vintage';

// Body view first, followed by the matching pallu and unfolded views.
const designs = [
  [[1, 191, 192], 'Rust Orange', 'Chocolate Gold', 'orange', '#B64C1C'],
  [[4, 5, 6, 7], 'Golden Yellow', 'Maroon', 'yellow', '#E9AC26'],
  [[8, 9, 10], 'Plum Checks', 'Peach Pink', 'purple', '#633149'],
  [[11, 12, 13], 'Forest Green', 'Gold', 'green', '#304438'],
  [[14, 15, 16], 'Dusty Rose', 'Purple Gold', 'pink', '#AF626E'],
  [[17, 18, 19], 'Antique Gold', 'Violet', 'yellow', '#C09742'],
  [[20, 21, 22], 'Royal Violet', 'Rani Pink', 'purple', '#6D2397'],
  [[23, 24, 25], 'Peach Pink', 'Dark Brown', 'pink', '#E48F87'],
  [[26, 27, 28], 'Espresso', 'Gold', 'brown', '#51372A'],
  [[29, 30, 31], 'Ivory Checks', 'Crimson', 'cream', '#ECE1C9'],
  [[32, 33, 34], 'Vermilion', 'Wine Gold', 'red', '#DE3920'],
  [[35, 36, 37], 'Ruby Red', 'Copper Gold', 'red', '#BF2340'],
  [[38, 39, 40], 'Scarlet', 'Champagne Gold', 'red', '#D3322E'],
  [[44, 45, 46], 'Rust Red', 'Gold', 'red', '#AA3520'],
  [[47, 48, 49], 'Cocoa Brown', 'Mustard Gold', 'brown', '#62423A'],
  [[59, 60, 61], 'Cream', 'Maroon Gold', 'cream', '#F5E8CE'],
  [[62, 63, 64], 'Emerald Checks', 'Magenta', 'green', '#167344'],
  [[65, 66, 67], 'Cobalt Checks', 'Raspberry', 'blue', '#2525A3'],
  [[68, 69, 70], 'Midnight Purple', 'Antique Gold', 'purple', '#322442'],
  [[71, 72, 73], 'Coral Peach', 'Chocolate', 'pink', '#EB9985'],
  [[74, 75, 76], 'Tangerine', 'Coffee Brown', 'orange', '#E06C22'],
  [[77, 78, 79], 'Vermilion Checks', 'Multicolour', 'red', '#C32820'],
  [[83, 84, 85], 'Walnut Brown', 'Red Gold', 'brown', '#693B2D'],
  [[86, 87, 88], 'Deep Chocolate', 'Pale Gold', 'brown', '#432428'],
  [[89, 90, 91], 'Olive Green', 'Rani Pink', 'green', '#818438'],
  [[92, 93, 94], 'Royal Blue', 'Silver', 'blue', '#142F8A'],
  [[95, 96, 97], 'Smoky Mauve', 'Temple Purple', 'purple', '#785675'],
  [[98, 99, 100], 'Moss Green', 'Bottle Green', 'green', '#61642E'],
  [[113, 114, 115], 'Amethyst', 'Purple Gold', 'purple', '#772799'],
  [[116, 117, 118], 'Bottle Green', 'Berry Pink', 'green', '#233F2F'],
  [[119, 120, 121], 'Rose Gold', 'Magenta', 'pink', '#C36A55'],
  [[122, 123, 124], 'Orchid Pink', 'Violet', 'pink', '#A02B79'],
  [[125, 126, 127], 'Leaf Green', 'Gold', 'green', '#33702E'],
  [[128, 129, 130], 'Lilac Checks', 'Navy Blue', 'purple', '#A18691'],
  [[131, 132, 133], 'Deep Violet', 'Antique Gold', 'purple', '#482580'],
  [[134, 135, 136], 'Brick Red', 'Blush Pink', 'red', '#AF251A'],
  [[137, 138, 139], 'Apricot', 'Wine Gold', 'orange', '#DEA47D'],
  [[140, 141, 142], 'Taupe Checks', 'Indigo', 'brown', '#887063'],
  [[143, 144, 145], 'Burgundy', 'Forest Green', 'red', '#692236'],
  [[146, 147, 148], 'Rosewood Checks', 'Midnight Blue', 'brown', '#86595B'],
  [[149, 150, 151], 'Coral Red', 'Aubergine', 'red', '#E46554'],
  [[152, 153, 154], 'Grape Purple', 'Maroon', 'purple', '#60288D'],
  [[155, 156, 157], 'Silver Grey Checks', 'Wine Green', 'grey', '#958790'],
  [[158, 159, 160], 'Teal Green', 'Chocolate Gold', 'green', '#276555'],
  [[161, 162, 163], 'Stone Checks', 'Ruby Gold', 'brown', '#A68E78'],
  [[164, 165, 166], 'Cinnamon Checks', 'Navy Gold', 'brown', '#947250'],
  [[167, 168, 169], 'Wine Red', 'Olive Gold', 'red', '#802F36'],
  [[170, 171, 172], 'Burnt Orange Stripes', 'Copper Gold', 'orange', '#A74917'],
  [[173, 174, 175], 'Deep Plum', 'Raspberry Gold', 'purple', '#572D3D'],
  [[176, 177, 178], 'Maroon', 'Green Gold', 'red', '#70232C'],
  [[179, 180, 181], 'Charcoal Stripes', 'Antique Gold', 'grey', '#484138'],
  [[182, 183, 184], 'Ocean Blue', 'Purple Checks', 'blue', '#156788'],
  [[185, 186, 187], 'Copper Floral', 'Maroon Temple', 'orange', '#AA5121'],
  [[188, 189, 190], 'Mocha Checks', 'Royal Blue', 'brown', '#9C7261'],
] as const;

// These exact three-photo sets already belong to Kanchipattu SKUs.
const shared = [0,45,99,108,117,141,144,153,156,159];

export async function installVintage(db: typeof prisma) {
  const key = 'vintage_kanchipattu_v1';
  if (await db.setting.findUnique({where:{key}})) return;
  const collection = await db.collection.upsert({
    where:{handle}, update:{title},
    create:{handle,title,accent:'#85542E',sortOrder:-5,showInNav:true,isRuleBased:false},
  });
  const category = await db.category.upsert({
    where:{slug:'vintage-kanchipattu'},update:{},
    create:{slug:'vintage-kanchipattu',name:title,kind:'fabric',showInNav:false},
  });

  const bannerId = 'store-banners';
  const row = await db.homeSection.findUnique({where:{id:bannerId}});
  if (row) {
    const slides = banners.parse(row.data);
    let changed = false;
    for (const slide of slides) {
      if (slide.id !== 'silk-vintage' || slide.target !== '/collections/vintage') continue;
      if (slide.name === 'Vintage') { slide.name = title; changed = true; }
      if (slide.headline === 'Vintage') { slide.headline = title; changed = true; }
    }
    if (changed) await db.homeSection.update({where:{id:bannerId},data:{data:slides}});
  }

  for (const [sortOrder,[photos,colourName,border,family,hex]] of designs.entries()) {
    const ref = String(photos[0]).padStart(3,'0');
    const id = 'tsvintage'+ref;
    const slug = 'vintage-kanchipattu-'+colourName.toLowerCase().replaceAll(' ','-')+'-'+ref;
    const name = colourName+' '+title+' Saree – '+border+' Border';
    await db.product.upsert({
      where:{id},update:{},
      create:{
        id,slug,name,fabric:title,border,categoryId:category.id,occasions:[],
        description:'<p>A '+colourName.toLowerCase()+' body with a '+border.toLowerCase()+' border. Select a photo for a closer look at the weave.</p>',
        blouseIncluded:false,lengthInfo:'Please confirm length and blouse details with the store.',
        price:400000,mrp:600000,isActive:true,
        colours:{create:{colourName,family,hex,stock:5}},
        collections:{create:{collectionId:collection.id,sortOrder}},
        images:{create:photos.map((n,i)=>({
          url:'/vintage/'+n+'.webp',alt:name+' — View '+(i+1),
          sortOrder:i,tag:i ? 'DETAIL' as const : 'FLATLAY' as const,
        }))},
      },
    });
  }
  for (const [i,n] of shared.entries()) {
    const pair = {collectionId:collection.id,productId:'tskanchi'+String(n).padStart(3,'0')};
    await db.collectionProduct.upsert({
      where:{collectionId_productId:pair},update:{},
      create:{...pair,sortOrder:designs.length+i},
    });
  }
  await db.setting.upsert({where:{key},update:{},create:{key,value:{count:designs.length+shared.length}}});
}
