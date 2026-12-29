import { noteServerVersion, onLiveInvalidation, publishLocalChange } from './live';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

type TokenGetter = () => Promise<string | null>;
let getToken: TokenGetter = async () => null;
export const setTokenGetter = (fn: TokenGetter) => {
  getToken = fn;
};

export const currentToken = () => getToken();

export async function api<T = unknown>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const read = !init.method || init.method === 'GET' || path === '/checkout/quote';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const token = path === '/bootstrap' ? null : !read ? await getToken() :
    await Promise.race([getToken(), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new ApiError(408, 'Session check timed out. Please retry.', 'timeout')), 15000);
    })]).finally(() => clearTimeout(timer));
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let body = init.body;
  if (init.json !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(init.json);
  }
  let res: Response;
  let text: string;
  const controller = !init.signal && read ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), path === '/bootstrap' ? 12000 : 30000) : undefined;
  try {
    res = await fetch(`/api${path}`, { ...init, headers, body, signal: init.signal ?? controller?.signal });
    text = await res.text();
  } catch {
    if (controller?.signal.aborted || init.signal?.aborted)
      throw new ApiError(408, 'The request timed out. Please retry.', 'timeout');
    throw new ApiError(0, 'You seem to be offline. Check your connection and try again.', 'offline');
  } finally { clearTimeout(timeout); }
  let data: unknown;
  try { data = text ? JSON.parse(text) : null; }
  catch { throw new ApiError(res.status, 'The store returned an unexpected response. Please retry.', 'invalid_response'); }
  if (!res.ok) {
    const e = (data as { error?: { message?: string; code?: string; details?: unknown } } | null)?.error;
    throw new ApiError(res.status, e?.message ?? 'Something went wrong. Please try again.', e?.code ?? 'error', e?.details);
  }
  noteServerVersion(res.headers.get('X-Content-Version'));
  if (!read && path.startsWith('/admin/')) publishLocalChange();
  return data as T;
}

export const get = <T,>(path: string) => api<T>(path);
export const post = <T,>(path: string, json?: unknown) => api<T>(path, { method: 'POST', json: json ?? {} });
export const put = <T,>(path: string, json?: unknown) => api<T>(path, { method: 'PUT', json: json ?? {} });
export const patch = <T,>(path: string, json?: unknown) => api<T>(path, { method: 'PATCH', json: json ?? {} });
export const del = <T,>(path: string) => api<T>(path, { method: 'DELETE' });

/** Tiny SWR-style cache so going back to a page is instant. */
const cache = new Map<string, { at: number; data: unknown }>();
export async function cached<T>(path: string, maxAgeMs = 10_000): Promise<T> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < maxAgeMs) return hit.data as T;
  const data = await get<T>(path);
  cache.set(path, { at: Date.now(), data });
  return data;
}
export const peek = <T,>(path: string) => cache.get(path)?.data as T | undefined;
export const clearCache = () => cache.clear();
onLiveInvalidation(clearCache);
