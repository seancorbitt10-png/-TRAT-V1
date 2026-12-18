// DELETE /api/account {confirm: "DELETE"}: deletes the signed-in person's account and everything saved for them.
// Uses the Supabase admin API with the service-role key. Without that key the route is off and says so.
// Every table in supabase/schema.sql references auth.users with "on delete cascade", so deleting the user removes
// their saved state, profile, usage counts, connections (encrypted keys), pending actions and audit rows.
// Erasable TypeScript only.
import type { Fetch } from './provider.ts';
import { authConfig, verifyUser, type AuthEnv } from './auth.ts';
import { serviceConfig, type UsageEnv } from './usage.ts';
import { cancelBeforeDelete, type BillingEnv } from './billing.ts';

type Out = { status: number; body: Record<string, unknown> };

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
  const head = { apikey: svc.key, authorization: 'Bearer ' + svc.key, 'content-type': 'application/json' };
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
