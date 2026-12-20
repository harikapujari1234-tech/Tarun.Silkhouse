import type { prisma } from '../db.ts';

const handle = 'uppada-pattu';
const title = 'Uppada Pattu';
const designs = [
  [7470, 'Lavender', 'Navy Blue', 'purple', '#C29BC7'],
  [7473, 'Royal Blue', 'Maroon', 'blue', '#253DA0'],
  [7482, 'Pearl Grey', 'Indigo', 'grey', '#D3CEDC'],
  [7488, 'Deep Violet', 'Copper', 'purple', '#552389'],
  [7491, 'Cobalt Blue', 'Rose Copper', 'blue', '#292A96'],
  [7494, 'Ocean Blue', 'Lime Green', 'blue', '#2679A8'],
  [7497, 'Ink Blue', 'Olive Gold', 'blue', '#23328B'],
  [7500, 'Blush Pink', 'Violet Gold', 'pink', '#EBB7C5'],
  [7518, 'Burnt Orange', 'Royal Blue', 'orange', '#AC512C'],
  [7521, 'Lotus Pink', 'Leaf Green', 'pink', '#DB5499'],
  [7524, 'Plum', 'Champagne Gold', 'purple', '#773080'],
  [7542, 'Rust Orange', 'Black Gold', 'orange', '#BB5528'],
  [7545, 'Cocoa Brown', 'Orchid Pink', 'brown', '#634043'],
  [7548, 'Golden Yellow', 'Magenta', 'yellow', '#DEBA19'],
  [7551, 'Mint Green', 'Aubergine Gold', 'green', '#A6BFB4'],
  [7554, 'Sand Beige', 'Cobalt Blue', 'cream', '#C5B69D'],
  [7557, 'Charcoal', 'Lime Green', 'grey', '#36353A'],
  [7560, 'Fuchsia', 'Wine Red', 'pink', '#E63E89'],
  [7563, 'Orchid Pink', 'Midnight Blue', 'pink', '#C85CB0'],
] as const;

export async function installUppada(db: typeof prisma) {
  const key = 'uppada_pattu_v1';
  if (await db.setting.findUnique({where:{key}})) return;
  const image = '/uppada-pattu/7521.webp';
  const collection = await db.collection.upsert({
    where:{handle},update:{showInNav:true},
    create:{handle,title,image,accent:'#216961',showInNav:true,isRuleBased:false,sortOrder:-4},
  });
  if (!collection.image) await db.collection.update({where:{id:collection.id},data:{image}});
  const category = await db.category.upsert({
    where:{slug:handle},update:{},create:{name:title,slug:handle,kind:'fabric',showInNav:false},
  });
  for (const [sortOrder,[first,colourName,border,family,hex]] of designs.entries()) {
    const id = 'tsuppada'+first;
    const name = colourName+' Uppada Pattu Saree – '+border+' Border';
    const slug = handle+'-'+colourName.toLowerCase().replaceAll(' ','-')+'-'+first;
    await db.product.upsert({
      where:{id},update:{},
      create:{
        id,slug,name,categoryId:category.id,fabric:title,border,occasions:[],isActive:true,
        description:'<p>A '+colourName.toLowerCase()+' body with a '+border.toLowerCase()+' border. Select a photo to see the weave up close.</p>',
        price:400000,mrp:600000,blouseIncluded:false,lengthInfo:'Please confirm length and blouse details with the store.',
        colours:{create:{colourName,family,hex,stock:5}},
        collections:{create:{collectionId:collection.id,sortOrder}},
        images:{create:['Body','Pallu','Unfolded detail'].map((label,i)=>({
          url:'/uppada-pattu/'+(first+i)+'.webp',alt:name+' — '+label,
          sortOrder:i,tag:i?'DETAIL' as const:'FLATLAY' as const,
        }))},
      },
    });
  }
  // Append to the admin's existing selection once, preserving custom order.
  const block = await db.homeSection.findFirst({
    where:{type:'collections'},orderBy:[{isVisible:'desc'},{sortOrder:'asc'}],
  });
  if (block) {
    const data = (block.data ?? {}) as Record<string,unknown>;
    const selected = data.circleKeys;
    if (Array.isArray(selected) && !selected.includes(collection.id) && !selected.includes(handle)) {
      await db.homeSection.update({where:{id:block.id},data:{data:{...data,circleKeys:[...selected,collection.id]}}});
    }
  }
  await db.setting.upsert({where:{key},update:{},create:{key,value:{count:designs.length}}});
}
