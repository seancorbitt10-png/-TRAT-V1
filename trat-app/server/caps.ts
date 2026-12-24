// The monthly AI allowance of the desk. Each owned copy adds its business's share; the server checks before the cost
// happens, and a check that fails means nothing runs. Erasable TypeScript only.
import type { Fetch } from './provider.ts';
import type { Db } from './db.ts';
import { entitlementByBusiness, type BillingEnv } from './billing.ts';
import { BUSINESS_CAPS, deskCapFor } from '../src/lib/pricing.ts';

export const monthStart = (now: number) => { const d = new Date(now); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString(); };
export const countSince = (db: Db, table: string, filter: string, since: string): Promise<number | null> => db.count(`${table}?select=id&${filter}&created_at=gte.${encodeURIComponent(since)}`);

/** Desk AI messages a month for this user: each paid copy adds its own business's allowance. */
export async function deskAiCap(env: BillingEnv, doFetch: Fetch, userId: string): Promise<number | null> {
  const e = await entitlementByBusiness(env, doFetch, userId);
  if (e === null) return null;
  if (e.byBiz === null) return e.total * BUSINESS_CAPS.deskAiPerMonth;
  return Object.entries(e.byBiz).reduce((a, [b, n]) => a + n * deskCapFor(b), 0);
}
/** Desk AI messages left this month, or null if it could not be checked (then nothing runs). */
export async function deskAiLeft(db: Db, env: BillingEnv, doFetch: Fetch, userId: string, now: number): Promise<number | null> {
  const cap = await deskAiCap(env, doFetch, userId);
  if (cap === null) return null;
  const used = await countSince(db, 'usage_events', `user_id=eq.${userId}&kind=eq.desk_ai`, monthStart(now));
  return used === null ? null : Math.max(0, cap - used);
}
export const recordUse = (db: Db, userId: string, kind: string) => db.post('usage_events', { user_id: userId, kind });
