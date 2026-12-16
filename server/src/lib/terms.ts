import { prisma } from '../db.ts';

export const returns = '<p>At Tarun Silk House, we take pride in offering beautiful, high-quality sarees sourced directly from skilled weavers, ensuring authentic craftsmanship and excellent quality. ❤️✨</p><p>Please note that we do not accept returns or exchanges unless the saree is received in a damaged condition. In case of any damage, an exchange will be provided after verification.</p><p>We kindly request you to record a parcel opening video while unboxing your order for any damage-related claims.</p><p>Thank you for choosing Tarun Silk House and trusting us! 🙏💖</p>';
export const shipping = '<p><strong>Prepaid</strong> · Full payment online • Free shipping • Estimated delivery in 2–3 days</p><p><strong>Cash on delivery</strong> · Pay 20% of the discounted product price plus the COD fee (approximately ₹500) online • Remaining balance on delivery • Estimated delivery in 8 days</p><p>Eligibility, the exact fee and the balance payable on delivery are shown at checkout.</p>';

// Apply once per store. Retain the previous copy and respect subsequent admin edits.
export async function installTerms(){
  const key='tarun_terms_advance_v1';
  await prisma.$transaction(async tx=>{
    if(await tx.setting.findUnique({where:{key}})) return;
    const old=await tx.page.findMany({where:{slug:{in:['returns','shipping']}},select:{slug:true,title:true,body:true}});
    const products=await tx.product.findMany({where:{price:{lt:600000},mrp:{lt:600000}},select:{id:true,mrp:true}});
    await tx.product.updateMany({where:{id:{in:products.map(p=>p.id)}},data:{mrp:600000}});
    const settings=await tx.setting.findUnique({where:{key:'cod'}});
    const cod={...(settings?.value as Record<string,never> || {}),fee:50000};
    await tx.setting.create({data:{key,value:JSON.parse(JSON.stringify({old,products,cod:settings?.value}))}});
    await tx.setting.upsert({where:{key:'cod'},create:{key:'cod',value:cod},update:{value:cod}});
    for(const [slug,title,body] of [['returns','Returns & exchanges',returns],['shipping','Shipping & payment',shipping]]){
      await tx.page.upsert({where:{slug},create:{slug,title,body},update:{title,body,seoTitle:title}});
    }
  });
}
