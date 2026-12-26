// The server's own access to the database (Supabase REST with the service-role key), behind a small interface so the
// tests can use a fake one. Never used from the browser. Erasable TypeScript only.
import type { Fetch } from './provider.ts';
import { bearer, serviceConfig, type UsageEnv } from './usage.ts';

export type Svc = { url: string; key: string };
export interface Db {
  get<T>(path: string): Promise<T[] | null>;
  post(table: string, row: Record<string, unknown> | Record<string, unknown>[], prefer?: string): Promise<boolean>;
  patch(path: string, patch: Record<string, unknown>): Promise<boolean>;
  del(path: string): Promise<boolean>;
  /** Changes rows only where the filter still matches, and says how many changed. Used to take work exactly once. */
  take(path: string, patch: Record<string, unknown>): Promise<number>;
  /** How many rows match, counted by the database (a plain read stops at 1,000 rows on Supabase). Null when it could not be read. */
  count(path: string): Promise<number | null>;
  /** Calls a database function that returns rows. */
  rpc<T>(fn: string, args: Record<string, unknown>): Promise<T[] | null>;
}

export function supabaseDb(s: Svc, doFetch: Fetch): Db {
  const call = async (method: string, path: string, body?: unknown, prefer = 'return=minimal') => {
    try {
      return await doFetch(s.url + '/rest/v1/' + path, { method, headers: { apikey: s.key, ...bearer(s.key), 'content-type': 'application/json', prefer }, body: (body === undefined ? undefined : JSON.stringify(body)) as never });
    } catch {
      return null;
    }
  };
  const rows = async <T>(r: Awaited<ReturnType<typeof call>>): Promise<T[] | null> => {
    if (!r || !r.ok) return null;
    const j = await r.json().catch(() => null);
    return Array.isArray(j) ? (j as T[]) : null;
  };
  return {
    get: async <T>(path: string) => rows<T>(await call('GET', path)),
    async post(table, row, prefer = 'return=minimal') { const r = await call('POST', table, row, prefer); return !!r && r.ok; },
    async patch(path, patch) { const r = await call('PATCH', path, patch); return !!r && r.ok; },
    async del(path) { const r = await call('DELETE', path); return !!r && r.ok; },
    async take(path, patch) { return (await rows(await call('PATCH', path, patch, 'return=representation')))?.length ?? 0; },
    async count(path) {
      const r = await call('GET', path + (path.includes('limit=') ? '' : '&limit=1'), undefined, 'count=exact');
      if (!r || !r.ok) return null;
      const total = /\/(\d+)$/.exec((r as unknown as { headers?: { get(n: string): string | null } }).headers?.get('content-range') ?? '')?.[1];
      return total === undefined ? null : Number(total);
    },
    rpc: async <T>(fn: string, args: Record<string, unknown>) => rows<T>(await call('POST', 'rpc/' + fn, args)),
  };
}
export const dbFrom = (env: UsageEnv, doFetch: Fetch): Db | null => {
  const s = serviceConfig(env);
  return s ? supabaseDb(s, doFetch) : null;
};

/**
 * The oldest version of supabase/schema.sql this code works with. The file's last line writes its own version, which may be
 * newer: 2026-12-26 added background photos, and the site does without them until it is run.
 */
export const SCHEMA_VERSION = '2026-12-24';
/** 'ready', 'old' (schema.sql has to be run again), or 'unreachable'. A missing table answers with an error, which also means old. */
export async function schemaState(env: UsageEnv, doFetch: Fetch): Promise<'off' | 'ready' | 'old' | 'unreachable'> {
  const s = serviceConfig(env);
  if (!s) return 'off';
  try {
    const r = await doFetch(`${s.url}/rest/v1/trat_meta?select=value&key=eq.schema`, { method: 'GET', headers: { apikey: s.key, ...bearer(s.key) }, body: undefined as never });
    if (!r.ok) return r.status >= 500 || r.status === 401 || r.status === 403 ? 'unreachable' : 'old';
    const j = (await r.json().catch(() => [])) as { value?: string }[];
    return String(j?.[0]?.value ?? '') >= SCHEMA_VERSION ? 'ready' : 'old';
  } catch {
    return 'unreachable';
  }
}
