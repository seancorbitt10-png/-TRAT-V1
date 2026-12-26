// DELETE /api/account {confirm: "DELETE"}: deletes the signed-in person's account and everything saved for them.
// Uses the Supabase admin API with the service-role key. Without that key the route is off and says so.
// Every table in supabase/schema.sql references auth.users with "on delete cascade", so deleting the user removes
// their saved state, profile, usage counts, connections (encrypted keys), pending actions and audit rows.
// Erasable TypeScript only.
import type { Fetch } from './provider.ts';
import { authConfig, verifyUser, type AuthEnv } from './auth.ts';
import { bearer, serviceConfig, type UsageEnv } from './usage.ts';
import { cancelBeforeDelete, type BillingEnv } from './billing.ts';

type Out = { status: number; body: Record<string, unknown> };

/** Longest saved state, in characters. The database refuses more than about 1 MB. */
const STATE_CHARS = 1_500_000;
/**
 * GET and POST /api/account?op=state: the signed-in person's own saved app data. The browser reads and writes its row
 * directly (src/lib/auth.ts); this is the way round for a database that lets no browser in yet, which is how Supabase
 * makes them since 2026 until supabase/schema.sql has been run again. The row is always the verified user's own.
 */
export async function handleState(req: { method: string; token?: string; body: unknown }, env: AuthEnv & UsageEnv, doFetch: Fetch): Promise<Out> {
  const svc = serviceConfig(env);
  if (!authConfig(env) || !svc) return { status: 503, body: { error: 'not_available' } };
  const user = await verifyUser(env, req.token ?? '', doFetch);
  if (!user) return { status: 401, body: { error: 'sign_in_required' } };
  const head = { apikey: svc.key, ...bearer(svc.key), 'content-type': 'application/json' };
  try {
    if (req.method === 'GET') {
      const r = await doFetch(`${svc.url}/rest/v1/app_state?select=state&user_id=eq.${encodeURIComponent(user.id)}`, { method: 'GET', headers: head, body: undefined as never });
      const rows = r.ok ? await r.json() : null;
      return Array.isArray(rows) ? { status: 200, body: { state: rows[0]?.state ?? null } } : { status: 502, body: { error: 'read_failed' } };
    }
    const state = (req.body as { state?: unknown } | null)?.state;
    if (!state || typeof state !== 'object' || Array.isArray(state) || JSON.stringify(state).length > STATE_CHARS) return { status: 400, body: { error: 'bad_request' } };
    const r = await doFetch(`${svc.url}/rest/v1/app_state?on_conflict=user_id`, { method: 'POST', headers: { ...head, prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ user_id: user.id, state, updated_at: new Date().toISOString() }) });
    return r.ok ? { status: 200, body: { ok: true } } : { status: 502, body: { error: 'save_failed' } };
  } catch {
    return { status: 502, body: { error: req.method === 'GET' ? 'read_failed' : 'save_failed' } };
  }
}

export async function handleDeleteAccount(req: { method: string; token?: string; body: unknown }, env: AuthEnv & UsageEnv & BillingEnv, doFetch: Fetch, log: (l: Record<string, unknown>) => void = (l) => console.log(JSON.stringify({ kind: 'trat_account', ...l }))): Promise<Out> {
  if (req.method !== 'DELETE') return { status: 405, body: { error: 'method_not_allowed' } };
  const svc = serviceConfig(env);
  if (!authConfig(env) || !svc) return { status: 503, body: { error: 'not_available' } };
  const user = await verifyUser(env, req.token ?? '', doFetch);
  if (!user) return { status: 401, body: { error: 'sign_in_required' } };
  if ((req.body as { confirm?: unknown } | null)?.confirm !== 'DELETE') return { status: 400, body: { error: 'confirm_required' } };
  // Stop any paid plan first. If Stripe can't be reached, nothing is deleted, so nobody keeps paying for a gone account.
  const billing = await cancelBeforeDelete(env, doFetch, user.id);
  log({ op: 'cancel_plan', result: billing });
  if (billing === 'failed') return { status: 502, body: { error: 'billing_cancel_failed' } };
  const head = { apikey: svc.key, ...bearer(svc.key), 'content-type': 'application/json' };
  try {
    // The saved state is removed explicitly first, so it is gone even if the database was set up without the cascade.
    await doFetch(`${svc.url}/rest/v1/app_state?user_id=eq.${encodeURIComponent(user.id)}`, { method: 'DELETE', headers: head, body: undefined as never });
    const r = await doFetch(`${svc.url}/auth/v1/admin/users/${encodeURIComponent(user.id)}`, { method: 'DELETE', headers: head, body: undefined as never });
    log({ op: 'delete_account', ok: r.ok, status: r.status });
    return r.ok ? { status: 200, body: { ok: true } } : { status: 502, body: { error: 'delete_failed' } };
  } catch {
    log({ op: 'delete_account', ok: false });
    return { status: 502, body: { error: 'delete_failed' } };
  }
}
