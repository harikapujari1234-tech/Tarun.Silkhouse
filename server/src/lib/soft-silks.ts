import type { prisma } from '../db.ts';

// First frame, number of views, body colour, border, filter family, swatch.
const designs = [
  [7476,3,'Burnt Orange','Black Gold','orange','#B34D28'],
  [7479,3,'Vermilion','Violet Gold','red','#D93C20'],
  [7485,3,'Copper Brown','Royal Blue','brown','#995134'],
  [7503,3,'Charcoal','Magenta Gold','grey','#35313C'],
  [7506,3,'Rani Pink','Violet','pink','#D32866'],
  [7512,3,'Forest Green','Wine Pink','green','#284A3F'],
  [7515,3,'Peacock Blue','Magenta','blue','#14658E'],
  [7527,3,'Slate Grey','Copper Red','grey','#60635C'],
  [7566,3,'Mustard Gold','Maroon','yellow','#C0A020'],
  [7569,3,'Deep Teal','Ruby Red','green','#195152'],
  [7572,1,'Leaf Green','Red Gold','green','#488139'],
  [7575,3,'Orchid Pink','Antique Gold','pink','#B43788'],
  [7578,3,'Emerald Green','Crimson','green','#1D885E'],
  [7581,3,'Fuchsia','Black Gold','pink','#CA3E9C'],
  [7584,3,'Ocean Blue','Plum Gold','blue','#1A5592'],
  [7587,3,'Royal Purple','Navy Silver','purple','#823EA2'],
  [7590,3,'Berry Pink','Sky Blue','pink','#95315B'],
  [7593,3,'Mulberry','Indigo Silver','purple','#913C78'],
  [7596,3,'Olive Gold','Red Gold','yellow','#988319'],
  [7599,3,'Wine Red','Bottle Green','red','#78363B'],
] as const;

export async function installSoftSilks(db: typeof prisma) {
  const key = 'soft_silks_v1';
  if (await db.setting.findUnique({where:{key}})) return;
  const handle = 'soft-silks';
  const collection = await db.collection.upsert({
    where:{handle},update:{},
    create:{handle,title:'Soft Silks',accent:'#634287',sortOrder:-4,showInNav:true,
      image:'/boutique/soft-silks.webp#lx=50,8,1',isRuleBased:false},
  });
  const category = await db.category.upsert({
    where:{slug:handle},update:{},create:{name:'Soft Silks',slug:handle,kind:'fabric',showInNav:false},
  });
  for (const [sortOrder,[first,count,colourName,border,family,hex]] of designs.entries()) {
    const id = 'tssoft'+first;
    const name = colourName+' Soft Silk Saree – '+border+' Border';
    const slug = 'soft-silk-'+colourName.toLowerCase().replaceAll(' ','-')+'-'+first;
    await db.product.upsert({
      where:{id},update:{},
      create:{
        id,slug,name,categoryId:category.id,fabric:'Soft Silk',border,occasions:[],isActive:true,
        description:'<p>A '+colourName.toLowerCase()+' body with a '+border.toLowerCase()+' border. Select a photo to see the weave up close.</p>',
        price:400000,mrp:600000,blouseIncluded:false,lengthInfo:'Please confirm length and blouse details with the store.',
        colours:{create:{colourName,family,hex,stock:5}},
        collections:{create:{collectionId:collection.id,sortOrder}},
        images:{create:['Body','Pallu','Unfolded detail'].slice(0,count).map((label,i)=>({
          url:'/soft-silks/'+(first+i)+'.webp',alt:name+' — '+label,
          sortOrder:i,tag:i?'DETAIL' as const:'FLATLAY' as const,
        }))},
      },
    });
  }
  await db.setting.upsert({where:{key},update:{},create:{key,value:{count:designs.length}}});
}
