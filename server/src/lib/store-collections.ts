import { prisma } from '../db.ts';

export const range = [
  ['Meenakari', 'meenakari', '#136259'],
  ['Kanchipattu', 'kanchipattu', '#90244A'],
  ['Vintage', 'vintage', '#85542E'],
  ['Soft Silks', 'soft-silks', '#634287'],
  ['Semi Silks', 'semi-silks', '#22447B'],
  ['Red Wedding Traditional', 'red-wedding-traditional', '#AE1326'],
  ['Muhurtham Off White Combinations', 'muhurtham-off-white-combinations', '#90733E'],
] as const;

const key = 'tarun_collections_v1';
export async function installCollections() {
  if (await prisma.setting.findUnique({ where: { key } })) return;
  await prisma.$transaction(
    async (tx) => {
      if (await tx.setting.findUnique({ where: { key } })) return;
      const ids: string[] = [];
      for (const [i, [title, handle, accent]] of range.entries()) {
        const existing = await tx.collection.findFirst({ where: { OR: [{ handle }, { title }] } });
        const row = existing
          ? await tx.collection.update({ where: { id: existing.id }, data: { showInNav: true } })
          : await tx.collection.create({
              data: { title, handle, accent, sortOrder: i - range.length, showInNav: true, isRuleBased: false },
            });
        ids.push(row.id);
      }
      const block = await tx.homeSection.findFirst({
        where: { type: 'collections' },
        orderBy: [{ isVisible: 'desc' }, { sortOrder: 'asc' }],
      });
      const old = (block?.data ?? {}) as Record<string, unknown>;
      const previous = Array.isArray(old.circleKeys)
        ? old.circleKeys.filter((v): v is string => typeof v === 'string' && !v.startsWith('@') && !ids.includes(v))
        : [];
      const data = { ...old, circleKeys: [...ids, ...previous] };
      if (block) await tx.homeSection.update({ where: { id: block.id }, data: { data, isVisible: true } });
      else
        await tx.homeSection.create({
          data: { type: 'collections', title: 'Explore All Collections', data, isVisible: true },
        });
      await tx.setting.create({ data: { key, value: { ids } } });
    },
    { timeout: 30000 },
  );
}
