// Connections: a person's saved platform keys (encrypted), the actions the agent proposed, and the audit log.
// Two backends behind one interface: Supabase REST with the service-role key (real), and memory (tests only).
// The feature is OFF unless CONNECTIONS_KEY, sign-in and the service-role key are all configured.
// Secrets never leave this module in plain text except into the platform call itself. Erasable TypeScript only.
import type { Fetch } from './provider.ts';
import { authConfig, verifyUser, type AuthEnv } from './auth.ts';
import { serviceConfig, type UsageEnv } from './usage.ts';
import { connectionsKey, seal, type SecretEnv, type Sealed } from './secretbox.ts';
import { ADAPTERS } from './providers/index.ts';

export type ConnEnv = AuthEnv & UsageEnv & SecretEnv & { AGENT_PAUSED?: string };
export type ActionStatus = 'pending' | 'approved' | 'rejected' | 'executed' | 'failed' | 'cancelled';
export interface PendingAction {
  id: string;
  user_id: string;
  instance_id: string;
  provider: string;
  action: string;
  input: Record<string, unknown>;
  summary: string;
  customer_facing: boolean;
  status: ActionStatus;
  result?: Record<string, unknown> | null;
}
export interface AuditRow {
  user_id: string;
  instance_id: string;
  provider: string;
  action: string;
  approver: string;
  payload_hash: string;
  result: string;
}
export interface ConnInfo {
  provider: string;
  connected: boolean;
  created_at?: string;
}

export interface ConnStore {
  saveSecret(user: string, provider: string, s: Sealed): Promise<boolean>;
  getSecret(user: string, provider: string): Promise<Sealed | null>;
  /** Deletes the encrypted secret and marks the connection revoked. */
  revoke(user: string, provider: string): Promise<boolean>;
  list(user: string): Promise<ConnInfo[] | null>;
  createPending(a: Omit<PendingAction, 'id' | 'status'>): Promise<string | null>;
  getPending(id: string, user: string): Promise<PendingAction | null>;
  /** Moves one action from one status to another only if it is still in `from`. True when this call made the move. */
  transition(id: string, user: string, from: ActionStatus, to: ActionStatus, result?: Record<string, unknown>): Promise<boolean>;
  cancelAllPending(user: string): Promise<number>;
  audit(row: AuditRow): Promise<void>;
  /** The person's own pause switch (public.profiles.paused). Null when it could not be read. */
  paused(user: string): Promise<boolean | null>;
  setPaused(user: string, paused: boolean): Promise<boolean>;
}

/** Feature switch. Every part must be present or the whole feature stays off. */
export const connectionsEnabled = (env: ConnEnv) => !!(connectionsKey(env) && authConfig(env) && serviceConfig(env));
export const aadFor = (user: string, provider: string) => `trat-connection:v1:${user}:${provider}`;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function supabaseConnStore(env: ConnEnv, doFetch: Fetch): ConnStore {
  const cfg = serviceConfig(env)!;
  const head = (extra: Record<string, string> = {}) => ({ 'content-type': 'application/json', apikey: cfg.key, authorization: 'Bearer ' + cfg.key, ...extra });
  const rest = async (method: string, path: string, body?: unknown, extra?: Record<string, string>) => {
    const r = await doFetch(cfg.url + '/rest/v1/' + path, { method, headers: head(extra), body: (body === undefined ? undefined : JSON.stringify(body)) as never });
    let json: any = null;
    try {
      json = await r.json();
    } catch {
      json = null;
    }
    return { ok: r.ok, json };
  };
  const q = encodeURIComponent;
  const safe = async <T>(f: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await f();
    } catch {
      return fallback;
    }
  };
  return {
    saveSecret: (u, p, s) =>
      safe(async () => (await rest('POST', 'connections?on_conflict=user_id,provider', { user_id: u, provider: p, secret_ct: s.ct, secret_iv: s.iv, key_version: s.v, revoked_at: null, created_at: new Date().toISOString() }, { prefer: 'resolution=merge-duplicates,return=minimal' })).ok, false),
    getSecret: (u, p) =>
      safe(async () => {
        const r = await rest('GET', `connections?user_id=eq.${q(u)}&provider=eq.${q(p)}&revoked_at=is.null&select=secret_ct,secret_iv,key_version`);
        const row = r.ok && Array.isArray(r.json) ? r.json[0] : null;
        return row?.secret_ct && row?.secret_iv ? { ct: row.secret_ct, iv: row.secret_iv, v: Number(row.key_version) } : null;
      }, null),
    revoke: (u, p) => safe(async () => (await rest('PATCH', `connections?user_id=eq.${q(u)}&provider=eq.${q(p)}`, { secret_ct: null, secret_iv: null, revoked_at: new Date().toISOString() }, { prefer: 'return=minimal' })).ok, false),
    list: (u) =>
      safe(async () => {
        const r = await rest('GET', `connections?user_id=eq.${q(u)}&select=provider,created_at,revoked_at`);
        return r.ok && Array.isArray(r.json) ? r.json.map((x: any) => ({ provider: String(x.provider), connected: !x.revoked_at, created_at: x.created_at })) : null;
      }, null),
    createPending: (a) =>
      safe(async () => {
        const r = await rest('POST', 'pending_actions?select=id', { ...a, status: 'pending' }, { prefer: 'return=representation' });
        return r.ok && Array.isArray(r.json) && r.json[0]?.id ? String(r.json[0].id) : null;
      }, null),
    getPending: (id, u) =>
      safe(async () => {
        const r = await rest('GET', `pending_actions?id=eq.${q(id)}&user_id=eq.${q(u)}&select=*`);
        return r.ok && Array.isArray(r.json) && r.json[0] ? (r.json[0] as PendingAction) : null;
      }, null),
    // The status filter in the URL makes this a compare-and-set: two approvals at once cannot both run the action.
    transition: (id, u, from, to, result) =>
      safe(async () => {
        const r = await rest('PATCH', `pending_actions?id=eq.${q(id)}&user_id=eq.${q(u)}&status=eq.${from}&select=id`, { status: to, decided_at: new Date().toISOString(), ...(result ? { result } : {}) }, { prefer: 'return=representation' });
        return r.ok && Array.isArray(r.json) && r.json.length === 1;
      }, false),
    cancelAllPending: (u) =>
      safe(async () => {
        const r = await rest('PATCH', `pending_actions?user_id=eq.${q(u)}&status=eq.pending&select=id`, { status: 'cancelled', decided_at: new Date().toISOString() }, { prefer: 'return=representation' });
        return r.ok && Array.isArray(r.json) ? r.json.length : 0;
      }, 0),
    audit: (row) => safe(async () => void (await rest('POST', 'audit_log', row, { prefer: 'return=minimal' })), undefined),
    paused: (u) =>
      safe(async () => {
        const r = await rest('GET', `profiles?user_id=eq.${q(u)}&select=paused`);
        if (!r.ok || !Array.isArray(r.json)) return null;
        return r.json[0] ? !!r.json[0].paused : false;
      }, null),
    setPaused: (u, p) => safe(async () => (await rest('POST', 'profiles?on_conflict=user_id', { user_id: u, paused: p, updated_at: new Date().toISOString() }, { prefer: 'resolution=merge-duplicates,return=minimal' })).ok, false),
  };
}

/** In-memory store for tests. Not used in production: without the database the feature is off. */
export function memoryConnStore(): ConnStore & { dump(): string; audits: AuditRow[]; actions: Map<string, PendingAction> } {
  const secrets = new Map<string, { s: Sealed | null; created_at: string }>();
  const actions = new Map<string, PendingAction>();
  const audits: AuditRow[] = [];
  const pausedSet = new Set<string>();
  let n = 0;
  const k = (u: string, p: string) => u + '|' + p;
  return {
    actions,
    audits,
    dump: () => JSON.stringify({ secrets: [...secrets.entries()], actions: [...actions.values()], audits }),
    saveSecret: async (u, p, s) => (secrets.set(k(u, p), { s, created_at: new Date().toISOString() }), true),
    getSecret: async (u, p) => secrets.get(k(u, p))?.s ?? null,
    revoke: async (u, p) => {
      const c = secrets.get(k(u, p));
      if (c) c.s = null;
      return true;
    },
    list: async (u) => [...secrets.entries()].filter(([key]) => key.startsWith(u + '|')).map(([key, v]) => ({ provider: key.split('|')[1], connected: !!v.s, created_at: v.created_at })),
    createPending: async (a) => {
      const id = `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
      actions.set(id, { ...a, id, status: 'pending' });
      return id;
    },
    getPending: async (id, u) => {
      const a = actions.get(id);
      return a && a.user_id === u ? { ...a } : null;
    },
    transition: async (id, u, from, to, result) => {
      const a = actions.get(id);
      if (!a || a.user_id !== u || a.status !== from) return false;
      a.status = to;
      if (result) a.result = result;
      return true;
    },
    cancelAllPending: async (u) => {
      let c = 0;
      for (const a of actions.values()) if (a.user_id === u && a.status === 'pending') (a.status = 'cancelled'), c++;
      return c;
    },
    audit: async (row) => void audits.push({ ...row }),
    paused: async (u) => pausedSet.has(u),
    setPaused: async (u, p) => (p ? pausedSet.add(u) : pausedSet.delete(u), true),
  };
}

export interface ConnDeps {
  store?: ConnStore;
  log?: (line: Record<string, unknown>) => void;
}
type Out = { status: number; body: Record<string, unknown> };
const defaultLog = (l: Record<string, unknown>) => console.log(JSON.stringify({ kind: 'trat_connections', ...l }));

async function who(env: ConnEnv, token: string | undefined, doFetch: Fetch): Promise<string | null> {
  return (await verifyUser(env, token ?? '', doFetch))?.id ?? null;
}

/** GET (list), POST (save a key), DELETE (revoke) /api/connections. */
export async function handleConnections(req: { method: string; token?: string; body: unknown }, env: ConnEnv, doFetch: Fetch, deps: ConnDeps = {}): Promise<Out> {
  if (!['GET', 'POST', 'DELETE'].includes(req.method)) return { status: 405, body: { error: 'method_not_allowed' } };
  const providers = Object.values(ADAPTERS).map((a) => ({ id: a.id, name: a.name }));
  if (!connectionsEnabled(env)) return req.method === 'GET' ? { status: 200, body: { enabled: false, providers, connections: [] } } : { status: 503, body: { error: 'not_available' } };
  const user = await who(env, req.token, doFetch);
  if (!user) return { status: 401, body: { error: 'sign_in_required' } };
  const store = deps.store ?? supabaseConnStore(env, doFetch);
  const log = deps.log ?? defaultLog;

  if (req.method === 'GET') {
    const list = await store.list(user);
    return list ? { status: 200, body: { enabled: true, providers, connections: list } } : { status: 503, body: { error: 'store_unavailable' } };
  }
  const b = req.body as { provider?: unknown; key?: unknown } | null;
  const adapter = b && typeof b.provider === 'string' ? ADAPTERS[b.provider] : undefined;
  if (!adapter) return { status: 400, body: { error: 'unknown_provider' } };

  if (req.method === 'DELETE') {
    const ok = await store.revoke(user, adapter.id);
    // Revoking also cancels anything still waiting to run, so nothing queued can use the old access.
    if (ok) await store.cancelAllPending(user);
    log({ op: 'revoke', provider: adapter.id, ok });
    return ok ? { status: 200, body: { ok: true } } : { status: 503, body: { error: 'store_unavailable' } };
  }

  // POST: check the key with a read-only call, then encrypt and store it. The key is never returned or logged.
  const key = typeof b?.key === 'string' ? b.key.trim() : '';
  if (!key || key.length > 2000) return { status: 400, body: { error: 'invalid_key' } };
  const v = await adapter.verify(key, doFetch);
  if (v !== 'ok') {
    log({ op: 'connect', provider: adapter.id, ok: false, reason: v });
    return { status: v === 'invalid' ? 400 : 502, body: { error: v === 'invalid' ? 'invalid_key' : 'provider_unreachable' } };
  }
  const sealed = await seal(key, connectionsKey(env)!, aadFor(user, adapter.id));
  const ok = await store.saveSecret(user, adapter.id, sealed);
  log({ op: 'connect', provider: adapter.id, ok });
  return ok ? { status: 200, body: { ok: true, provider: adapter.id, connected: true } } : { status: 503, body: { error: 'store_unavailable' } };
}

/** POST /api/pause {paused}: the person's own kill switch. Pausing cancels every action waiting for approval. */
export async function handlePause(req: { method: string; token?: string; body: unknown }, env: ConnEnv, doFetch: Fetch, deps: ConnDeps = {}): Promise<Out> {
  if (req.method !== 'POST') return { status: 405, body: { error: 'method_not_allowed' } };
  if (!authConfig(env) || !serviceConfig(env)) return { status: 503, body: { error: 'not_available' } };
  const user = await who(env, req.token, doFetch);
  if (!user) return { status: 401, body: { error: 'sign_in_required' } };
  const p = (req.body as { paused?: unknown } | null)?.paused;
  if (typeof p !== 'boolean') return { status: 400, body: { error: 'bad_request' } };
  const store = deps.store ?? supabaseConnStore(env, doFetch);
  if (!(await store.setPaused(user, p))) return { status: 503, body: { error: 'store_unavailable' } };
  const cancelled = p ? await store.cancelAllPending(user) : 0;
  (deps.log ?? defaultLog)({ op: 'pause', paused: p, cancelled });
  return { status: 200, body: { ok: true, paused: p, cancelled } };
}
