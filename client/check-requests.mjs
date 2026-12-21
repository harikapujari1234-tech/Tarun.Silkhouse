import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { transformSync } from 'esbuild';

const mod = {};
let calls = 0;
let handle = () => Response.json({ ok: true });
runInNewContext(transformSync(readFileSync(new URL('src/lib/api.ts', import.meta.url), 'utf8'), {
  loader: 'ts', format: 'cjs',
}).code, {
  module: mod, Headers, AbortController, clearTimeout, setTimeout: fn => setTimeout(fn, 10),
  fetch: async (url, init) => { calls++; return handle(url, init); },
});
const { get, post, setTokenGetter } = mod.exports;
setTokenGetter(() => new Promise(() => {}));
assert.equal((await get('/bootstrap')).ok, true);
await assert.rejects(get('/admin/products'), { code: 'timeout' });
assert.equal(calls, 1);
setTokenGetter(async () => 'test');
handle = () => new Response('<html>Unavailable</html>', { status: 503 });
await assert.rejects(get('/admin/reports'), { status: 503, code: 'invalid_response' });
handle = () => { throw Error('offline'); };
await assert.rejects(post('/checkout/quote'), { code: 'offline' });
handle = (_, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(Error('timeout'))));
await assert.rejects(post('/checkout/quote'), { code: 'timeout' });
handle = (_, { headers, signal }) => Response.json({
  authenticated: headers.get('Authorization') === 'Bearer test', timed: !!signal,
});
assert.equal((await post('/checkout/quote')).authenticated, true);
assert.equal((await post('/checkout/place')).timed, false);
assert.equal(calls, 6);
console.log('Passed session timeout, 503, offline, quote recovery and no automatic payment retries');
