import { installMeena } from './meena.ts';
import { prisma } from '../db.ts';
import { banners } from './banners.ts';

export const range = [
  ['Meenakari', 'meenakari', '#136259'],
  ['Kanchipattu', 'kanchipattu', '#90244A'],
  ['Vintage', 'vintage', '#85542E'],
  ['Soft Silks', 'soft-silks', '#634287'],
  ['Semi Silks', 'semi-silks', '#22447B'],
  ['Red Wedding Traditional', 'red-wedding-traditional', '#AE1326'],
  ['Muhurtham Off White Combinations', 'muhurtham-off-white-combinations', '#90733E'],
] as const;

const key = 'tarun_collections_v2';
export async function installCollections() {
  await installRange();
  await installPortraits();
  await installMeena(prisma);
}

async function installRange() {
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
      const data = { ...old, circleKeys: ids };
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

export const portraits = [
  ['muhurtham-off-white-combinations', 'Off-White Muhurtham', 'Ivory silk with a crimson wedding procession woven into the border.', '#fff4df', '#76162a'],
  ['soft-silks', 'Soft Silks', 'Sky blue checks, silver motifs and a royal blue border.', '#eaf5fb', '#133e76'],
  ['vintage', 'Vintage', 'Fine gold motifs scattered across rich violet silk.', '#f8eef7', '#56204f'],
  ['red-wedding-traditional', 'Traditional Wedding Reds', 'Gold vines and elephant borders on vivid bridal red.', '#fff0e5', '#8b1721'],
].map(([handle, headline, body, bg, ink]) => ({
  id: 'silk-' + handle, name: headline, enabled: true, mode: 'custom',
  desktop: '/boutique/' + handle + '.webp', mobile: '', headline, body,
  kicker: 'Tarun Silks', button: 'Explore collection', offer: '', bg, ink, accent: ink,
  target: '/collections/' + handle, code: '', start: '', end: '',
}));

async function installPortraits() {
  const key = 'tarun_portraits_v1';
  if (await prisma.setting.findUnique({ where: { key } })) return;
  await prisma.$transaction(async (tx) => {
    await tx.setting.create({ data: { key, value: true } });
    const id = 'store-banners';
    const row = await tx.homeSection.findUnique({ where: { id } });
    const added = [];
    for (const slide of portraits) {
      const handle = slide.target.split('/')[2];
      const collection = await tx.collection.findUnique({ where: { handle } });
      if (!collection) continue;
      if (!collection.image) {
        await tx.collection.update({ where: { handle }, data: { image: slide.desktop + '#lx=50,8,1' } });
      }
      added.push(slide);
    }
    const data = banners.parse([...added, ...banners.parse(row?.data ?? [])]);
    await tx.homeSection.upsert({
      where: { id }, create: { id, type: 'banner-list', isVisible: false, data }, update: { data },
    });
  }, { timeout: 30000 });
}
