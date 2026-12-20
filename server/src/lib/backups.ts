import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm, readdir, access } from 'node:fs/promises';
import { join, isAbsolute, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { env } from '../env.ts';
import { uploadRoot } from './storage.ts';

export async function backup() {
  const dir = process.env.PRIVATE_BACKUP_DIR;
  if (!dir) return;
  if (!isAbsolute(dir) || [uploadRoot, process.cwd()].some((root) => resolve(dir).startsWith(resolve(root))))
    throw Error('Use a private directory outside the site and uploads');
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const date = new Date().toISOString().slice(0, 10),
    file = join(dir, 'tarun-' + date + '.sql.gz'),
    tmp = file + '.' + process.pid + '.part';
  if (
    await access(file).then(
      () => true,
      () => false,
    )
  )
    return;
  const u = new URL(env.DATABASE_URL);
  const child = spawn(
    'mysqldump',
    [
      '--single-transaction',
      '--quick',
      '--no-tablespaces',
      '--host=' + u.hostname,
      '--port=' + (u.port || 3306),
      '--user=' + decodeURIComponent(u.username),
      '--',
      decodeURIComponent(u.pathname.slice(1)),
    ],
    {
      env: { PATH: process.env.PATH, MYSQL_PWD: decodeURIComponent(u.password) },
      stdio: ['ignore', 'pipe', 'ignore'],
    },
  );
  try {
    const [[code]] = await Promise.all([
      once(child, 'close'),
      pipeline(child.stdout, createGzip(), createWriteStream(tmp, { mode: 0o600, flags: 'wx' })),
    ]);
    if (code !== 0) throw Error('Database dump failed');
    await rename(tmp, file);
    const files = (await readdir(dir)).filter((f) => /^tarun-\d{4}-\d\d-\d\d\.sql\.gz$/.test(f)).sort();
    for (const old of files.slice(0, -7)) await rm(join(dir, old));
  } catch (e) {
    child.kill();
    await rm(tmp, { force: true });
    throw e;
  }
}
