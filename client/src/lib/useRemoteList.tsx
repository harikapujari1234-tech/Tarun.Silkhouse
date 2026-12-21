import { useEffect, useState } from 'react';
import { get } from './api';

export function useRemoteList<T>(path: string | null, update: (rows: T[]) => void, delay = 0) {
  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loadedPath, setLoadedPath] = useState<string | null>(null);
  const load = () => retry(n => n + 1);
  useEffect(() => {
    if (!path) { setFailed(false); update([]); return; }
    let active = true;
    setFailed(false);
    const timer = setTimeout(() => {
      get<{ items: T[] }>(path).then(r => {
        if (!Array.isArray(r?.items)) throw Error('Invalid list');
        if (active) { update(r.items); setLoadedPath(path); }
      }).catch(() => { if (active) setFailed(true); });
    }, delay);
    return () => { active = false; clearTimeout(timer); };
  }, [path, attempt, update, delay]);
  return [load, failed ? <div role="alert" className="my-4 text-danger">
    Could not load this list. <button type="button" className="underline" onClick={load}>Retry</button>
  </div> : path && loadedPath !== path ? <p role="status">Loading…</p> : null] as const;
}
