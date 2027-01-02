import { installMuhurtham } from './muhurtham.ts';
import { installSoftSilks } from './soft-silks.ts';
import { installUppada } from './uppada.ts';
import { installVintage } from './vintage.ts';
import { installKanchipattu } from './kanchipattu.ts';
import { installTerms } from './terms.ts';
import { installPolicies } from './policies.ts';
import { recordFailure, installMeena, verifyMeena } from './meena.ts';
import { bump } from './cache.ts';
import { installCollections } from './store-collections.ts';
// Startup only installs store data. Demo content is an explicit CLI operation.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prisma } from '../db.ts';
import { log } from './log.ts';

let state: 'pending' | 'ready' | 'failed' = 'pending';
let attempts = 0;
let step = 'schema';
let setupError: {step:string, code:string} | undefined;
export const setupIssue = () => setupError;
let catalogue: 'pending' | 'ready' | 'failed' = 'pending';
export const catalogueState = () => catalogue;

async function prepareCatalogue() {
  if (catalogue === 'ready' && await verifyMeena(prisma)) return;
  try {
    await installMeena(prisma);
    if (!await verifyMeena(prisma)) throw new Error('No visible Meenakari products after import');
    catalogue = 'ready';
    bump();
  } catch (error) {
    catalogue = 'failed';
    recordFailure(error);
    bump();
    log.error('meenakari_import_failed', { err: String(error) });
    throw error;
  }
}

export const setupState = () => state;

function findInitSql(): string | null {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(here, 'init.sql'), // dist/init.sql (production bundle)
    path.join(here, '../../prisma/init.sql'), // server/src/lib → server/prisma (dev)
    path.join(process.cwd(), 'server/prisma/init.sql'),
    path.join(process.cwd(), 'prisma/init.sql'),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

async function tablesExist() {
  const rows = await prisma.$queryRawUnsafe<{ n: bigint | number }[]>(
    "SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('Product','HomeSection','Order','Setting')",
  );
  return Number(rows[0]?.n ?? 0) >= 4;
}

async function createTables() {
  const file = findInitSql();
  if (!file) throw new Error('init.sql not found next to the server — cannot create tables');
  const sql = fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter((l) => !l.trim().startsWith('--'))
    .join('\n');
  const statements = sql
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const st of statements) {
    try {
      await prisma.$executeRawUnsafe(st);
    } catch (e) {
      const msg = String(e);
      // Re-running is harmless: ignore "already exists" / duplicate foreign keys.
      if (/already exists|Duplicate (key|foreign)|errno: 121|ER_FK_DUP_NAME|1826|1061/i.test(msg)) continue;
      throw e;
    }
  }
  log.info('db_tables_created', { statements: statements.length });
}

export async function setupDatabase() {
  try {
    step = 'schema';
    if (process.env.AUTO_SETUP !== 'false') {
      if (!(await tablesExist())) {
        step = 'create_tables';
        await createTables();
      }
      // Protect the store on rollback to versions that seed when this flag is absent.
      step = 'setup_marker';
      await prisma.setting.upsert({
        where: { key: 'setup_done' },
        create: { key: 'setup_done', value: { at: new Date().toISOString() } }, update: {},
      });
    }
    step = 'inventory'; await prepareCatalogue();
    step = 'collections'; await installCollections();
    step = 'kanchipattu'; await installKanchipattu(prisma); bump();
    step = 'vintage'; await installVintage(prisma); bump();
    step = 'uppada'; await installUppada(prisma); bump();
    step = 'soft-silks'; await installSoftSilks(prisma); bump();
    step = 'muhurtham'; await installMuhurtham(prisma); bump();
    step = 'policies'; await installTerms(); await installPolicies();
    step = 'stock'; await initializeStock();
    setupError = undefined; state = 'ready';
  } catch (e) {
    const code = String((e as {code?:string})?.code);
    setupError = {step,code:/^(P[0-9]{4}|ER_[A-Z_]+)$/.test(code) ? code : 'failed'};
    // An existing store may still accept products when legacy setup or schema discovery fails.
    if (step !== 'inventory' && catalogue !== 'ready') await prepareCatalogue().catch(() => {});
    state = 'failed';
    attempts++;
    log.error('db_setup_failed', { attempt: attempts, err: String((e as Error)?.stack ?? e) });
    // Database briefly unreachable or the server was busy: try again (every 20 s, up to ~10 minutes).
    if (attempts < 30) setTimeout(() => void setupDatabase(), 20_000).unref();
  }
}

// One stock count per colour. Subsequent sales and manual adjustments must survive restarts.
async function initializeStock() {
  const key = 'stock_five_20261216';
  await prisma.$transaction(async tx => {
    if (await tx.setting.findUnique({ where: { key } })) return;
    await tx.setting.create({ data: { key, value: { at: new Date().toISOString() } } });
    await tx.productColour.updateMany({ where: { stock: { not: 5 } }, data: { stock: 5 } });
  });
  bump();
}
