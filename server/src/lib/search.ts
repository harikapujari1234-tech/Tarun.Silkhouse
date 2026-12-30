import { prisma } from '../db.ts';
import { contentVersion } from './cache.ts';

type SearchDoc = {
  id: string;
  name: string;
  nameLower: string;
  fabric: string;
  weave: string;
  work: string;
  border: string;
  pallu: string;
  description: string;
  occasions: string[];
  families: string[];
  colourNames: string[];
  hexFamilies: string[];
};

const STOP_WORDS = new Set([
  'saree', 'sarees', 'sari', 'saris', 'colour', 'colours', 'color', 'colors',
  'in', 'for', 'with', 'and', 'the', 'of', 'a', 'an', 'shade', 'shades', 'tone', 'tones',
  'show', 'me', 'find', 'buy', 'all', 'please',
]);

const SINGULARS: Record<string, string> = {
  reds: 'red', pinks: 'pink', blues: 'blue', greens: 'green', yellows: 'yellow',
  golds: 'gold', oranges: 'orange', purples: 'purple', violets: 'violet', whites: 'white',
  blacks: 'black', browns: 'brown', greys: 'grey', grays: 'grey', creams: 'cream',
  corals: 'coral', silks: 'silk', pastels: 'pastel', maroons: 'maroon', peaches: 'peach',
  borders: 'border', weddings: 'wedding',
};

const COLOUR_MAP: Record<string, { families: string[]; terms: string[] }> = {
  red: {
    families: ['red'],
    terms: ['red', 'maroon', 'crimson', 'ruby', 'scarlet', 'sindoor', 'vermilion', 'kumkum', 'brick', 'burgundy', 'garnet', 'cherry', 'chilli', 'wine', 'mehroon', 'meroon', 'mahroon', 'rust red', 'tomato', 'blood'],
  },
  maroon: {
    families: ['red'],
    terms: ['maroon', 'wine', 'burgundy', 'crimson', 'ruby', 'plum', 'mehroon', 'meroon', 'mahroon'],
  },
  crimson: {
    families: ['red'],
    terms: ['crimson', 'red', 'ruby', 'maroon', 'scarlet'],
  },
  pink: {
    families: ['pink'],
    terms: ['pink', 'rose', 'rani', 'magenta', 'fuchsia', 'blush', 'lotus', 'salmon', 'gulabi', 'onion', 'plum pink', 'baby pink', 'hot pink', 'dusty pink', 'coral pink'],
  },
  rose: {
    families: ['pink'],
    terms: ['rose', 'pink', 'blush', 'rani', 'dusty pink', 'salmon'],
  },
  rani: {
    families: ['pink'],
    terms: ['rani', 'magenta', 'pink', 'fuchsia', 'hot pink'],
  },
  magenta: {
    families: ['pink', 'purple'],
    terms: ['magenta', 'rani', 'fuchsia', 'pink', 'plum'],
  },
  blue: {
    families: ['blue'],
    terms: ['blue', 'navy', 'royal', 'cobalt', 'sapphire', 'indigo', 'teal', 'peacock', 'aqua', 'turquoise', 'sky', 'cyan', 'cerulean', 'powder blue', 'powder aqua', 'ice blue', 'denim', 'prussian'],
  },
  navy: {
    families: ['blue'],
    terms: ['navy', 'blue', 'indigo', 'royal', 'midnight'],
  },
  cobalt: {
    families: ['blue'],
    terms: ['cobalt', 'royal', 'sapphire', 'blue', 'indigo'],
  },
  sapphire: {
    families: ['blue'],
    terms: ['sapphire', 'cobalt', 'royal', 'blue', 'navy'],
  },
  turquoise: {
    families: ['blue', 'green'],
    terms: ['turquoise', 'aqua', 'teal', 'peacock', 'rama', 'sea green'],
  },
  aqua: {
    families: ['blue', 'green'],
    terms: ['aqua', 'turquoise', 'teal', 'powder aqua', 'sky', 'sea green'],
  },
  teal: {
    families: ['blue', 'green'],
    terms: ['teal', 'peacock', 'rama', 'aqua', 'turquoise', 'sea green'],
  },
  peacock: {
    families: ['blue', 'green'],
    terms: ['peacock', 'teal', 'rama', 'turquoise', 'royal blue'],
  },
  green: {
    families: ['green'],
    terms: ['green', 'emerald', 'olive', 'pistachio', 'pista', 'mint', 'bottle', 'mehendi', 'mehndi', 'sage', 'jade', 'rama', 'parrot', 'leaf', 'lime', 'moss', 'forest', 'sea green'],
  },
  pista: {
    families: ['green'],
    terms: ['pista', 'pistachio', 'mint', 'sage', 'green'],
  },
  pistachio: {
    families: ['green'],
    terms: ['pistachio', 'pista', 'mint', 'sage', 'green'],
  },
  emerald: {
    families: ['green'],
    terms: ['emerald', 'green', 'bottle', 'jade'],
  },
  olive: {
    families: ['green'],
    terms: ['olive', 'mehendi', 'mehndi', 'moss', 'green'],
  },
  yellow: {
    families: ['yellow', 'gold'],
    terms: ['yellow', 'mustard', 'haldi', 'lemon', 'turmeric', 'marigold', 'sunflower', 'ochre', 'amber', 'gold', 'golden', 'mango', 'canary', 'butter'],
  },
  gold: {
    families: ['yellow', 'gold'],
    terms: ['gold', 'golden', 'mustard', 'yellow', 'ochre', 'amber', 'champagne', 'antique gold'],
  },
  golden: {
    families: ['yellow', 'gold'],
    terms: ['golden', 'gold', 'mustard', 'yellow', 'champagne'],
  },
  mustard: {
    families: ['yellow', 'gold'],
    terms: ['mustard', 'yellow', 'haldi', 'gold', 'ochre', 'turmeric', 'amber'],
  },
  haldi: {
    families: ['yellow', 'gold'],
    terms: ['haldi', 'yellow', 'mustard', 'turmeric', 'marigold', 'gold'],
  },
  orange: {
    families: ['orange'],
    terms: ['orange', 'tangerine', 'saffron', 'kesar', 'coral', 'terracotta', 'rust', 'peach', 'apricot', 'salmon', 'copper', 'sindoori'],
  },
  saffron: {
    families: ['orange', 'yellow'],
    terms: ['saffron', 'kesar', 'orange', 'tangerine', 'marigold'],
  },
  tangerine: {
    families: ['orange'],
    terms: ['tangerine', 'orange', 'saffron', 'coral'],
  },
  coral: {
    families: ['orange', 'pink'],
    terms: ['coral', 'peach', 'salmon', 'terracotta', 'orange', 'pink'],
  },
  peach: {
    families: ['orange', 'pink'],
    terms: ['peach', 'coral', 'apricot', 'salmon', 'blush'],
  },
  rust: {
    families: ['orange', 'brown', 'red'],
    terms: ['rust', 'terracotta', 'copper', 'orange', 'brick', 'brown'],
  },
  terracotta: {
    families: ['orange', 'brown'],
    terms: ['terracotta', 'rust', 'copper', 'brick', 'orange', 'brown'],
  },
  purple: {
    families: ['purple'],
    terms: ['purple', 'violet', 'lavender', 'lilac', 'mauve', 'plum', 'wine', 'jamun', 'brinjal', 'grape', 'magenta', 'amethyst', 'mulberry', 'berry', 'orchid'],
  },
  violet: {
    families: ['purple'],
    terms: ['violet', 'purple', 'lavender', 'lilac', 'mauve', 'plum', 'jamun'],
  },
  lavender: {
    families: ['purple'],
    terms: ['lavender', 'lilac', 'mauve', 'violet', 'purple'],
  },
  lilac: {
    families: ['purple'],
    terms: ['lilac', 'lavender', 'mauve', 'violet', 'purple'],
  },
  plum: {
    families: ['purple', 'red'],
    terms: ['plum', 'wine', 'purple', 'maroon', 'burgundy', 'berry', 'mauve'],
  },
  wine: {
    families: ['red', 'purple'],
    terms: ['wine', 'maroon', 'burgundy', 'plum', 'ruby', 'berry', 'crimson'],
  },
  white: {
    families: ['cream', 'white'],
    terms: ['white', 'off white', 'off-white', 'ivory', 'cream', 'porcelain', 'pearl', 'milk', 'beige', 'champagne', 'sand', 'muhurtham', 'ecru', 'kora'],
  },
  cream: {
    families: ['cream', 'white'],
    terms: ['cream', 'ivory', 'off white', 'off-white', 'white', 'porcelain', 'sand', 'beige', 'champagne', 'pearl', 'muhurtham'],
  },
  ivory: {
    families: ['cream', 'white'],
    terms: ['ivory', 'cream', 'off white', 'off-white', 'white', 'porcelain', 'beige', 'champagne', 'pearl', 'muhurtham'],
  },
  black: {
    families: ['grey', 'black'],
    terms: ['black', 'charcoal', 'jet', 'ebony', 'onyx', 'graphite', 'dark grey', 'slate'],
  },
  grey: {
    families: ['grey', 'black'],
    terms: ['grey', 'gray', 'silver', 'ash', 'slate', 'charcoal', 'pewter', 'smoke'],
  },
  gray: {
    families: ['grey', 'black'],
    terms: ['gray', 'grey', 'silver', 'ash', 'slate', 'charcoal', 'pewter', 'smoke'],
  },
  silver: {
    families: ['grey', 'cream', 'white'],
    terms: ['silver', 'grey', 'gray', 'ash', 'pearl', 'ivory', 'silver beige'],
  },
  brown: {
    families: ['brown'],
    terms: ['brown', 'bronze', 'copper', 'rust', 'terracotta', 'tan', 'chocolate', 'cocoa', 'coffee', 'camel', 'chestnut', 'taupe', 'walnut'],
  },
  bronze: {
    families: ['brown', 'orange', 'gold'],
    terms: ['bronze', 'copper', 'brown', 'gold', 'rust'],
  },
  copper: {
    families: ['brown', 'orange'],
    terms: ['copper', 'bronze', 'rust', 'terracotta', 'brown'],
  },
  beige: {
    families: ['cream', 'brown'],
    terms: ['beige', 'sand', 'cream', 'ivory', 'taupe', 'champagne', 'fawn', 'silver beige'],
  },
  pastel: {
    families: ['cream', 'pink', 'blue', 'green'],
    terms: ['pastel', 'peach', 'blush', 'mint', 'lavender', 'lilac', 'powder', 'aqua', 'pistachio', 'ivory', 'cream', 'rose', 'sage', 'sky', 'dusty'],
  },
};

const OCCASION_MAP: Record<string, string> = {
  wedding: 'wedding',
  bridal: 'wedding',
  bride: 'wedding',
  muhurtham: 'wedding',
  festive: 'festive',
  festival: 'festive',
  diwali: 'festive',
  pongal: 'festive',
  party: 'party',
  reception: 'party',
  office: 'office',
  work: 'office',
  everyday: 'everyday',
  daily: 'everyday',
  casual: 'everyday',
  gift: 'gifting',
  gifting: 'gifting',
};

function hexToFamily(hex: string | null | undefined): string | null {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  if (d < 0.08) {
    if (l >= 0.85) return 'cream';
    if (l <= 0.25) return 'black';
    return 'grey';
  }
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  if (s < 0.18) {
    if (l >= 0.8) return 'cream';
    if (l <= 0.28) return 'grey';
    return 'grey';
  }
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;

  if (l >= 0.86 && s < 0.65) return 'cream';
  if (h >= 345 || h < 14) return l < 0.36 ? 'red' : 'red';
  if (h < 38) return l < 0.4 ? 'brown' : 'orange';
  if (h < 68) return l < 0.4 ? 'brown' : 'yellow';
  if (h < 165) return 'green';
  if (h < 255) return 'blue';
  if (h < 305) return 'purple';
  return 'pink';
}

export function expandColourFilter(values: string[]): string[] {
  const out = new Set<string>();
  for (const v of values) {
    const key = v.trim().toLowerCase();
    out.add(key);
    if (key === 'white') out.add('cream');
    if (key === 'cream') out.add('white');
    if (key === 'gold') out.add('yellow');
    if (key === 'yellow') out.add('gold');
    if (key === 'black') out.add('grey');
    if (key === 'grey') out.add('black');
    if (key === 'gray') {
      out.add('grey');
      out.add('black');
    }
  }
  return Array.from(out);
}

let cachedIndex: { version: number; at: number; docs: SearchDoc[] } | null = null;

async function getSearchIndex(): Promise<SearchDoc[]> {
  const ver = contentVersion();
  if (cachedIndex && cachedIndex.version === ver && Date.now() - cachedIndex.at < 30_000) {
    return cachedIndex.docs;
  }
  const rows = await prisma.product.findMany({
    where: { isActive: true },
    select: {
      id: true,
      name: true,
      fabric: true,
      weave: true,
      work: true,
      border: true,
      pallu: true,
      description: true,
      occasions: true,
      colours: { select: { colourName: true, family: true, hex: true } },
    },
  });
  const docs: SearchDoc[] = rows.map((p) => {
    const occRaw = Array.isArray(p.occasions) ? p.occasions : [];
    const families = new Set<string>();
    const hexFamilies = new Set<string>();
    const colourNames: string[] = [];
    for (const c of p.colours) {
      if (c.family) families.add(c.family.trim().toLowerCase());
      if (c.colourName) colourNames.push(c.colourName.trim().toLowerCase());
      const hf = hexToFamily(c.hex);
      if (hf) hexFamilies.add(hf);
    }
    return {
      id: p.id,
      name: p.name,
      nameLower: p.name.toLowerCase(),
      fabric: (p.fabric || '').toLowerCase(),
      weave: (p.weave || '').toLowerCase(),
      work: (p.work || '').toLowerCase(),
      border: (p.border || '').toLowerCase(),
      pallu: (p.pallu || '').toLowerCase(),
      description: (p.description || '').toLowerCase(),
      occasions: occRaw.map((o) => String(o).toLowerCase()),
      families: Array.from(families),
      colourNames,
      hexFamilies: Array.from(hexFamilies),
    };
  });
  cachedIndex = { version: ver, at: Date.now(), docs };
  return docs;
}

function hasWord(text: string, term: string): boolean {
  if (!text) return false;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(text);
}

/**
 * Smart ranked product search over active sarees.
 * Returns null if the query only contained filler words (e.g. "sarees").
 * Otherwise returns matched product IDs sorted by relevance score descending.
 */
export async function searchProductIds(raw: string): Promise<{ id: string; score: number }[] | null> {
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').trim();
  if (!cleaned) return null;

  const parts = cleaned
    .replace(/\boff[\s-]+white\b/g, 'off-white')
    .split(/\s+/)
    .map((t) => SINGULARS[t] ?? t)
    .filter(Boolean);

  const meaningful = parts.filter((t) => !STOP_WORDS.has(t));
  const tokens = meaningful.slice(0, 6);
  if (!tokens.length) return null;

  const docs = await getSearchIndex();
  const hits: { id: string; score: number }[] = [];

  for (const doc of docs) {
    let total = 0;
    let matchedAll = true;

    for (const token of tokens) {
      const key = token === 'off-white' ? 'cream' : token;
      const syn = COLOUR_MAP[key];
      const occ = OCCASION_MAP[token];
      let score = 0;

      // Exact database colour family match (highest signal for colour searches).
      if (syn?.families.some((f) => doc.families.includes(f))) {
        score += 120;
      }

      // Exact token match in product name / colour names.
      if (hasWord(doc.nameLower, token) || doc.colourNames.some((cn) => hasWord(cn, token))) {
        score += 100;
      } else if (doc.nameLower.includes(token) || doc.colourNames.some((cn) => cn.includes(token))) {
        score += 70;
      }

      // Exact token in fabric / weave / work / border / pallu.
      if (
        doc.fabric.includes(token) ||
        doc.weave.includes(token) ||
        doc.work.includes(token) ||
        doc.border.includes(token) ||
        doc.pallu.includes(token)
      ) {
        score += 55;
      }

      // Colour synonym shades in name / colourName / border / pallu.
      if (syn) {
        let nameSynHit = false;
        let detailSynHit = false;
        for (const term of syn.terms) {
          if (term === token) continue;
          if (!nameSynHit && (hasWord(doc.nameLower, term) || doc.colourNames.some((cn) => hasWord(cn, term)))) {
            nameSynHit = true;
          }
          if (!detailSynHit && (doc.border.includes(term) || doc.pallu.includes(term))) {
            detailSynHit = true;
          }
          if (nameSynHit && detailSynHit) break;
        }
        if (nameSynHit) score += 45;
        if (detailSynHit) score += 25;

        // Swatch hex fallback if admin didn't fill family or name doesn't contain colour word.
        if (score === 0 && syn.families.some((f) => doc.hexFamilies.includes(f))) {
          score += 20;
        }
      }

      // Occasion match.
      if (occ && doc.occasions.includes(occ)) {
        score += 30;
      }

      // Description match.
      if (doc.description.includes(token)) {
        score += 10;
      }

      if (score === 0) {
        matchedAll = false;
        break;
      }
      total += score;
    }

    if (matchedAll) hits.push({ id: doc.id, score: total });
  }

  hits.sort((a, b) => b.score - a.score);
  return hits;
}
