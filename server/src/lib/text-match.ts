import { prisma } from '../db.ts';

/**
 * Text matching without Prisma's startsWith / contains / endsWith filters.
 * Those become `LIKE CONCAT(?, '%')`, which the live MariaDB rejects with a 500.
 * Match in memory and read the chosen rows by key instead.
 */
export function matchesText(query: string, ...values: (string | null | undefined)[]) {
  const q = query.trim().toLowerCase();
  return values.some((v) => !!v && v.toLowerCase().includes(q));
}

/** Settings whose key starts with `prefix`, in key order. `newest` returns only the last N, latest first. */
export async function settingsByPrefix(prefix: string, newest?: number): Promise<{ key: string; value: unknown }[]> {
  const all = await prisma.setting.findMany({ select: { key: true } });
  let keys = all.map((r) => r.key).filter((k) => k.startsWith(prefix)).sort();
  if (newest) keys = keys.reverse().slice(0, newest);
  if (!keys.length) return [];
  const rows = new Map((await prisma.setting.findMany({ where: { key: { in: keys } } })).map((r) => [r.key, r]));
  return keys.flatMap((key) => {
    const row = rows.get(key);
    if (!row) return [];
    let value: unknown = row.value;
    if (typeof value === 'string') {
      try {
        value = JSON.parse(value);
      } catch {
        /* a plain string */
      }
    }
    return [{ key, value }];
  });
}
