import type { prisma } from '../db.ts';

const handle = 'muhurtham-off-white-combinations';
const title = 'Muhurtham Off White Combinations';
// Identical galleries already in the catalogue share one stock record.
const shared = [
  'tsmeena81130',
  'tsmeena81315',
  'tsvintage029',
  'tsmeena81370',
  'tsmeena81380',
  'tsmeena82056',
  'tsmeena81410',
  'tsmeena81420',
  'tsmeena81445',
  'tskanchi111',
  'tsvintage059',
  'tsmeena6732',
  'tsmeena81005',
];
const designs = [
  [[3682, 3683, 3684], 'Antique Ivory', 'Brick Red'],
  [[4974, 4975, 4976], 'Sand Ivory', 'Rose Copper'],
  [[5419, 5420, 5421], 'Buttercream', 'Turmeric Gold'],
  [[6293, 6294, 6295], 'Honey Cream', 'Burnt Orange'],
  [[6498, 6499, 6500], 'Cream Checks', 'Rust Red'],
  [[6525, 6526, 6527], 'Butter Ivory', 'Garnet'],
  [[6714, 6715, 6716], 'Antique Gold', 'Deep Plum'],
  [[6833, 6835, 6836], 'Shell White', 'Burgundy'],
  [[7207, 7208, 7209], 'Pale Cream', 'Forest Green'],
  [[7225, 7226, 7227], 'Silk White', 'Chilli Red'],
  [[7228, 7229, 7230], 'Sand Gold', 'Persimmon'],
  [[7231, 7232, 7233, 7234], 'Taupe Ivory', 'Mocha'],
  [[7235, 7236, 7237, 7238], 'Champagne Gold', 'Ruby'],
  [[7239, 7240, 7241], 'Golden Cream', 'Copper Orange'],
  [[7242, 7243, 7244, 7245], 'Milk Ivory', 'Scarlet Gold'],
  [[7246, 7247, 7248], 'Floral Cream', 'Coral Red'],
  [[7249, 7250, 7251, 7252], 'Wheat Ivory', 'Red and Green'],
  [[7253, 7254, 7255], 'Pale Gold', 'Maroon Gold'],
  [[7256, 7257, 7258], 'Pearl Gold', 'Copper Red'],
  [[7259, 7260, 7261], 'Warm Champagne', 'Deep Red'],
  [[7262, 7263, 7264], 'Light Ivory', 'Cherry Red'],
  [[7265, 7266, 7267], 'Cream Beige', 'Magenta'],
  [[7281, 7282, 7283], 'Wheat Gold', 'Fuchsia'],
  [[7284, 7285, 7286], 'Cream Checks', 'Saffron Orange'],
  [[7287, 7288, 7289], 'Porcelain White', 'Tangerine'],
  [[7290, 7291, 7292], 'Sand Cream', 'Mustard Gold'],
] as const;

export async function installMuhurtham(db: typeof prisma) {
  const key = 'muhurtham_off_white_v1';
  if (await db.setting.findUnique({where:{key}})) return;
  const image = '/muhurtham/7235.webp';
  const collection = await db.collection.upsert({
    where:{handle},update:{},
    create:{handle,title,image,accent:'#90733E',showInNav:true,isRuleBased:false,sortOrder:7},
  });
  if (!collection.image) await db.collection.update({where:{id:collection.id},data:{image}});
  const category = await db.category.upsert({
    where:{slug:handle},update:{},create:{name:title,slug:handle,kind:'fabric',showInNav:false},
  });
  for (const [sortOrder,[photos,colourName,border]] of designs.entries()) {
    const first = photos[0];
    const id = 'tsmuhurtham'+first;
    const name = colourName+' Muhurtham Saree – '+border+' Border';
    const slug = handle+'-'+colourName.toLowerCase().replaceAll(' ','-')+'-'+first;
    await db.product.upsert({
      where:{id},update:{},
      create:{
        id,slug,name,categoryId:category.id,fabric:title,border,occasions:[],isActive:true,
        description:'<p>A '+colourName.toLowerCase()+' body with a '+border.toLowerCase()+' border. Select a photo to see the weave up close.</p>',
        price:400000,mrp:600000,blouseIncluded:false,lengthInfo:'Please confirm length and blouse details with the store.',
        colours:{create:{colourName,family:'cream',hex:'#fff4df',stock:5}},
        collections:{create:{collectionId:collection.id,sortOrder}},
        images:{create:photos.map((photo,i)=>({
          url:'/muhurtham/'+photo+'.webp',alt:name+' — View '+(i+1),
          sortOrder:i,tag:i?'DETAIL' as const:'FLATLAY' as const,
        }))},
      },
    });
  }
  for (const [i,productId] of shared.entries()) {
    const pair = {collectionId:collection.id,productId};
    await db.collectionProduct.upsert({
      where:{collectionId_productId:pair},update:{},
      create:{...pair,sortOrder:designs.length+i},
    });
  }
  await db.setting.upsert({where:{key},update:{},create:{key,value:{count:designs.length+shared.length}}});
}
