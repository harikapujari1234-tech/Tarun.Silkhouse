export const range = [
  ['Meenakari', 'meenakari', '#136259'],
  ['Kanchipattu', 'kanchipattu', '#90244A'],
  ['Vintage Kanchipattu', 'vintage', '#85542E'],
  ['Uppada Pattu', 'uppada-pattu', '#216961'],
  ['Soft Silks', 'soft-silks', '#634287'],
  ['Semi Silks', 'semi-silks', '#22447B'],
  ['Red Wedding Traditional', 'red-wedding-traditional', '#AE1326'],
  ['Muhurtham Off White Combinations', 'muhurtham-off-white-combinations', '#90733E'],
] as const;

export function featuredKeys(all: { handle: string; id?: string }[], picked: unknown) {
  if (Array.isArray(picked) && !picked.some((key) => typeof key !== 'string' || key.startsWith('@')))
    return picked as string[];
  return range.map(([, handle]) => all.find((c) => c.handle === handle)?.id || handle);
}
