'use client';

export class ApiClientError extends Error {
  constructor(public code: string, message: string, public details?: any, public network = false) { super(message); }
}

export async function api<T = any>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      method: init?.method ?? (init?.json !== undefined ? 'POST' : 'GET'),
      headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
      body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    });
  } catch {
    throw new ApiClientError('NETWORK', 'You appear to be offline', undefined, true);
  }
  let j: any;
  try { j = await res.json(); } catch { throw new ApiClientError('SERVER_ERROR', 'Unexpected server response'); }
  if (!j.ok) {
    if (j.error?.code === 'UNAUTHENTICATED' && typeof window !== 'undefined') window.location.href = '/login';
    if (j.error?.code === 'NO_VENDOR' && typeof window !== 'undefined' && !location.pathname.startsWith('/onboarding')) window.location.href = '/onboarding';
    throw new ApiClientError(j.error?.code ?? 'ERROR', j.error?.message ?? 'Request failed', j.error?.details);
  }
  return j.data as T;
}

// ---- offline retry queue (idempotent upserts replay safely) ----
const KEY = 'mt_queue_v1';
const read = (): any[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const write = (q: any[]) => { try { localStorage.setItem(KEY, JSON.stringify(q)); window.dispatchEvent(new Event('mt-queue')); } catch { /* storage unavailable */ } };
export const queueSize = () => (typeof window === 'undefined' ? 0 : read().length);

/** Save one delivery row. If the network is down, the tap is queued and replayed when we are back online. */
export async function saveLog(body: Record<string, unknown>): Promise<{ queued: boolean }> {
  try { await api('/api/v1/delivery-logs/upsert', { method: 'PUT', json: body }); return { queued: false }; }
  catch (e) {
    if (e instanceof ApiClientError && e.network) { write([...read(), body]); return { queued: true }; }
    throw e;
  }
}
let flushing = false;
export async function flushQueue(): Promise<number> {
  if (flushing) return 0;
  flushing = true;
  let done = 0;
  try {
    for (const item of read()) {
      try { await api('/api/v1/delivery-logs/upsert', { method: 'PUT', json: item }); }
      catch (e) { if (e instanceof ApiClientError && e.network) break; /* permanent errors (e.g. locked month) are dropped */ }
      write(read().slice(1)); done++;
    }
  } finally { flushing = false; }
  return done;
}

export const money = (n: number) => `Rs ${Math.round(n).toLocaleString('en-US')}`;
export const qty = (n: number) => Number(Number(n).toFixed(2)).toString();
export const todayKarachi = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
