import type { Request, Response } from 'express';

/**
 * Cache-busting + instant live sync (Server-Sent Events).
 * Every admin save calls `bump()`, which updates `version` and immediately pushes
 * the new version to all connected storefront/admin tabs within milliseconds.
 */
let version = Date.now();
const clients = new Set<Response>();
const MAX_CLIENTS = 500;
let heartbeat: ReturnType<typeof setInterval> | null = null;

function ensureHeartbeat() {
  if (heartbeat) return;
  heartbeat = setInterval(() => {
    if (!clients.size) {
      clearInterval(heartbeat!);
      heartbeat = null;
      return;
    }
    for (const res of clients) {
      try {
        res.write(': ping\n\n');
      } catch {
        clients.delete(res);
      }
    }
  }, 25_000);
  heartbeat.unref?.();
}

export const contentVersion = () => version;

export const bump = () => {
  version = Date.now();
  if (!clients.size) return;
  const payload = `data: {"version":${version}}\n\n`;
  for (const res of clients) {
    try {
      res.write(payload);
    } catch {
      clients.delete(res);
    }
  }
};

export function subscribeLive(req: Request, res: Response) {
  if (clients.size >= MAX_CLIENTS) {
    res.status(503).end();
    return;
  }
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(`retry: 3000\ndata: {"version":${version}}\n\n`);

  clients.add(res);
  ensureHeartbeat();

  const cleanup = () => {
    clients.delete(res);
  };
  req.on('close', cleanup);
  req.on('error', cleanup);
}
