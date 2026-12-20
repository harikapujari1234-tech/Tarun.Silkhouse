import { prisma, Prisma } from '../../db.ts';
import { HttpError } from '../../lib/errors.ts';
import { log } from '../../lib/log.ts';

export async function read<T>(stage: string, query: PromiseLike<T>): Promise<T> {
  try {
    return await query;
  } catch (err) {
    const code = String((err as {code?: string})?.code ?? '');
    const ref = stage + (/^P\d{4}$/.test(code) ? '-' + code : '');
    log.error('admin_read_failed', { ref, error: String(err) });
    throw new HttpError(500, 'Unable to read store data (' + ref + '). Please retry.', 'admin_read_failed');
  }
}

// Flat reads avoid large nested relation queries and per-product image limits.
export async function catalogueRows(where: Prisma.ProductWhereInput = {}) {
  const products = await read('products', prisma.product.findMany({
    where,
    select: {
      id: true, name: true, slug: true, fabric: true, price: true, mrp: true,
      isActive: true, isPinned: true, sortOrder: true, popularity: true,
    },
    orderBy: [{ isPinned: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }],
  }));
  const colours = await read('colours', prisma.productColour.findMany({
    select: { productId: true, id: true, colourName: true, hex: true, stock: true },
    orderBy: { sortOrder: 'asc' },
  }));
  const links = await read('collection-links', prisma.collectionProduct.findMany({
    select: { productId: true, collectionId: true },
  }));
  const rows = products.map(p => ({ ...p, colours: [] as typeof colours, collections: [] as typeof links }));
  const index = new Map(rows.map(p => [p.id, p]));
  for (const c of colours) index.get(c.productId)?.colours.push(c);
  for (const link of links) index.get(link.productId)?.collections.push(link);
  return rows;
}
