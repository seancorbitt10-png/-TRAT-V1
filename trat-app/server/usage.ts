// Daily AI-call allowance per person. Two backends behind one interface:
//  - Supabase (when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set): an atomic counter in the database
//    (public.increment_usage in supabase/schema.sql), so the cap holds across every serverless instance.
//  - Memory (otherwise): the old per-instance counter. Only a speed bump, as before.
// The plan always comes from the server (public.profiles), never from the browser. Erasable TypeScript only.
import type { Fetch } from './provider.ts';
import { BUSINESS_CAPS, PLAN_DAILY_CALLS } from '../src/lib/pricing.ts';
import type { PlanId } from '../src/types.ts';

export interface UsageEnv {
  SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  /** Optional ceiling on top of the plan allowance. In memory mode it is the whole cap (default 60), as before. */
  AGENT_USER_DAILY_CAP?: string;
}
export interface Profile {
  plan: PlanId;
  paused: boolean;
  /** Business copies paid for (per-business billing). 0 when none or when that billing is not used. */
  paid?: number;
}
export type Reserve = 'allowed' | 'denied' | 'error';
export interface UsageStore {
  kind: 'supabase' | 'memory';
  /** The person's plan and pause switch. Missing row = free, not paused. Null = could not read. */
  profile(userId: string): Promise<Profile | null>;
  /** Counts one call if today's count is below cap. Atomic. */
  reserve(userId: string, cap: number, now: number): Promise<Reserve>;
  /** Adds tokens after the call. Never throws. */
  record(userId: string, inTokens: number, outTokens: number, now: number): Promise<void>;
}

const PLANS: PlanId[] = ['free', 'go', 'plus', 'pro'];
/**
 * Supabase's older service_role key is a signed token and goes in the Authorization header too. Its newer secret keys
 * (sb_secret_...) are not, and are refused there: they go in the apikey header alone.
 */
export const bearer = (key: string): { authorization?: string } => (key.startsWith('sb_') ? {} : { authorization: 'Bearer ' + key });
export const serviceConfig = (env: UsageEnv) => {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = env.SUPABASE_SERVICE_ROLE_KEY || '';
  return url && key ? { url, key } : null;
};

/** The daily cap for a plan, with the optional env ceiling. */
export function dailyCap(env: UsageEnv, plan: PlanId | null, paid = 0): number {
  const ceiling = parseInt(env.AGENT_USER_DAILY_CAP || '', 10);
  if (!plan) return ceiling > 0 ? ceiling : 60; // memory mode: unchanged behavior
  // Each paid business adds its own allowance on top of the free one, so owning more businesses never squeezes any of them.
  const perBiz = paid > 0 ? PLAN_DAILY_CALLS.free + BUSINESS_CAPS.agentCallsPerDay * Math.min(paid, 100) : 0;
  const base = Math.max(PLAN_DAILY_CALLS[plan] ?? PLAN_DAILY_CALLS.free, perBiz);
  if (paid > 0) return base; // the env ceiling is for plan accounts; a paid business's allowance is what its fee covers
  return ceiling > 0 ? Math.min(base, ceiling) : base;
}

export function memoryUsage(): UsageStore & { reset(): void } {
  const days = new Map<string, { day: string; n: number; inT: number; outT: number }>();
  const today = (now: number) => new Date(now).toISOString().slice(0, 10);
  const rec = (id: string, now: number) => {
    const cur = days.get(id);
    const r = cur && cur.day === today(now) ? cur : { day: today(now), n: 0, inT: 0, outT: 0 };
    days.set(id, r);
    return r;
  };
  return {
    kind: 'memory',
    profile: async () => null,
    // No await between the check and the increment, so parallel calls in one instance cannot both pass.
    reserve: async (id, cap, now) => {
      const r = rec(id, now);
      if (r.n >= cap) return 'denied';
      r.n++;
      return 'allowed';
    },
    record: async (id, i, o, now) => {
      const r = rec(id, now);
      r.inT += i;
      r.outT += o;
    },
    reset: () => days.clear(),
  };
}

export function supabaseUsage(env: UsageEnv, doFetch: Fetch): UsageStore {
  const cfg = serviceConfig(env)!;
  const head = { 'content-type': 'application/json', apikey: cfg.key, ...bearer(cfg.key) };
  const rpc = async (p: { p_user: string; p_in: number; p_out: number; p_cap: number | null }) => {
    const r = await doFetch(cfg.url + '/rest/v1/rpc/increment_usage', { method: 'POST', headers: head, body: JSON.stringify(p) });
    if (!r.ok) throw new Error('rpc_' + r.status);
    return (await r.json()) === true;
  };
  return {
    kind: 'supabase',
    profile: async (id) => {
      try {
        const r = await doFetch(`${cfg.url}/rest/v1/profiles?select=plan,paused,paid_businesses&user_id=eq.${encodeURIComponent(id)}`, { method: 'GET', headers: head, body: undefined as never });
        if (!r.ok) return null;
        const rows = (await r.json()) as { plan?: string; paused?: boolean; paid_businesses?: number }[];
        const row = Array.isArray(rows) ? rows[0] : undefined;
        return { plan: PLANS.includes(row?.plan as PlanId) ? (row!.plan as PlanId) : 'free', paused: row?.paused === true, paid: Math.max(0, Math.floor(Number(row?.paid_businesses) || 0)) };
      } catch {
        return null;
      }
    },
    reserve: async (id, cap) => {
      try {
        return (await rpc({ p_user: id, p_in: 0, p_out: 0, p_cap: Math.max(0, Math.floor(cap)) })) ? 'allowed' : 'denied';
      } catch {
        return 'error';
      }
    },
    record: async (id, i, o) => {
      try {
        await rpc({ p_user: id, p_in: Math.max(0, Math.round(i)), p_out: Math.max(0, Math.round(o)), p_cap: null });
      } catch {
        /* the call already happened; a missed token count must not break the reply */
      }
    },
  };
}

const shared = memoryUsage();
export const resetMemoryUsage = () => shared.reset();
/** Picks the backend from the environment. The service-role key is only ever read here, on the server. */
export function usageStore(env: UsageEnv, doFetch: Fetch): UsageStore {
  return serviceConfig(env) ? supabaseUsage(env, doFetch) : shared;
}
