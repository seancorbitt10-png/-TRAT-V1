// Clients pay the user through $TRAT, on Stripe Connect. The user connects their own Stripe account; each client pays
// on Stripe's page, into that account, and Stripe hands $TRAT its 10% of every payment by itself. $TRAT never holds
// the money and never sees a card. Off until the Stripe keys and the second webhook secret are set.
// Erasable TypeScript only.
import type { Fetch } from './provider.ts';
import { dbFrom, type Db } from './db.ts';
import { form, stripe, verifyStripe } from './billing.ts';
import { serviceConfig } from './usage.ts';
import { heldForLawyer, siteBase, type DeskEnv } from './env.ts';
import { UUID } from './ai.ts';
import type { Out } from './cold.ts';
import { PLANNED_CUT } from '../src/lib/pricing.ts';
import { parseFacts, type ClientFacts } from '../src/lib/desk.ts';

export const connectOn = (env: DeskEnv) => !!(env.STRIPE_SECRET_KEY && env.STRIPE_CONNECT_WEBHOOK_SECRET && serviceConfig(env));
/** One call to Stripe's v2 API, which takes JSON and always needs its version named. */
async function stripeV2(env: DeskEnv, doFetch: Fetch, path: string, body: unknown, idem?: string): Promise<{ ok: boolean; j: Record<string, any> }> {
  try {
    const r = await doFetch('https://api.stripe.com/v2/core/' + path, { method: 'POST', headers: { authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, 'content-type': 'application/json', 'stripe-version': '2026-03-25.dahlia', ...(idem ? { 'idempotency-key': idem } : {}) }, body: JSON.stringify(body) });
    const j = ((await r.json().catch(() => ({}))) as Record<string, any>) ?? {};
    // Only Stripe's own error code, for the site owner's logs: it names what is missing in the Connect set-up.
    if (!r.ok) console.log(JSON.stringify({ kind: 'trat_connect', path, code: String(j.error?.code ?? '').slice(0, 80) }));
    return { ok: r.ok, j };
  } catch {
    return { ok: false, j: {} };
  }
}
const ACCT = /^acct_[A-Za-z0-9]{6,60}$/;
interface Prof { user_id: string; connect_account: string | null; connect_ready: boolean }
const profOf = async (db: Db, filter: string) => (await db.get<Prof>(`profiles?select=user_id,connect_account,connect_ready&${filter}`)) as Prof[] | null;

export interface PayClient { id: string; user_id: string; business_id: string; instance_id: string; status: string; facts: Partial<ClientFacts>; intake_token: string; price_cents?: number | null; pay_status?: string; pay_subscription?: string | null }

/** Whether the user can take payments yet, straight from Stripe when it is not known to be ready. */
async function refresh(db: Db, env: DeskEnv, doFetch: Fetch, p: Prof): Promise<{ ready: boolean; started: boolean; needs: string }> {
  if (!p.connect_account || !ACCT.test(p.connect_account)) return { ready: false, started: false, needs: '' };
  if (p.connect_ready) return { ready: true, started: true, needs: '' };
  const r = await stripe(env, doFetch, 'GET', 'accounts/' + p.connect_account);
  const ready = r.ok && r.j.charges_enabled === true;
  if (ready) await db.patch(`profiles?user_id=eq.${p.user_id}`, { connect_ready: true });
  return { ready, started: true, needs: ready ? '' : r.ok && r.j.details_submitted ? 'review' : 'details' };
}

export async function handleConnect(op: string, method: string, b: Record<string, unknown>, u: { id: string; email?: string }, env: DeskEnv, doFetch: Fetch, db: Db): Promise<Out | null> {
  if (op !== 'connect' && op !== 'connect-start') return null;
  if (!connectOn(env)) return { status: 200, body: { enabled: false } };
  const list = await profOf(db, `user_id=eq.${u.id}`);
  if (!list) return { status: 503, body: { error: 'needs_database' } };
  const p = list[0] ?? { user_id: u.id, connect_account: null, connect_ready: false };
  if (op === 'connect' && method === 'GET') {
    const s = await refresh(db, env, doFetch, p);
    const since = encodeURIComponent(new Date(Date.now() - 30 * 86_400_000).toISOString());
    const pay = s.started ? await db.get<{ amount_cents: number; fee_cents: number; paid_at: string; client_id: string | null }>(`client_payments?select=amount_cents,fee_cents,paid_at,client_id&user_id=eq.${u.id}&paid_at=gte.${since}&order=paid_at.desc&limit=200`) : [];
    return { status: 200, body: { enabled: true, ...s, payments: pay ?? [] } };
  }
  if (op !== 'connect-start' || method !== 'POST') return { status: 405, body: { error: 'method_not_allowed' } };
  let acct = p.connect_account && ACCT.test(p.connect_account) ? p.connect_account : '';
  if (!acct) {
    // The user's own full Stripe account: they own it, Stripe checks who they are, bills them its card fees and
    // carries the disputes with them. $TRAT only takes its share of each payment.
    // Stripe's newer Accounts API: new platforms can no longer create accounts through the older one.
    const r = await stripeV2(env, doFetch, 'accounts', {
      contact_email: u.email, dashboard: 'full', identity: { country: 'us' },
      configuration: { merchant: { capabilities: { card_payments: { requested: true } } } },
      defaults: { currency: 'usd', responsibilities: { fees_collector: 'stripe', losses_collector: 'stripe' } },
      metadata: { user_id: u.id },
    }, 'connect-' + u.id);
    acct = typeof r.j.id === 'string' ? r.j.id : '';
    if (!r.ok || !ACCT.test(acct)) return { status: 502, body: { error: 'stripe_error' } };
    if (!(await db.patch(`profiles?user_id=eq.${u.id}`, { connect_account: acct, connect_ready: false }))) return { status: 503, body: { error: 'needs_database' } };
  }
  const page = { refresh_url: siteBase(env) + '/#/clients?connect=again', return_url: siteBase(env) + '/#/clients?connect=done' };
  const link = await stripeV2(env, doFetch, 'account_links', { account: acct, use_case: { type: 'account_onboarding', account_onboarding: { configurations: ['merchant'], collection_options: { fields: 'eventually_due' }, ...page } } });
  if (!link.ok || typeof link.j.url !== 'string' || !/^https:\/\/(accounts|connect)\.stripe\.com\//.test(link.j.url)) return { status: 502, body: { error: 'stripe_error' } };
  return { status: 200, body: { url: link.j.url } };
}

/** Whether a client of this user can pay right now, and on which account. */
export async function payable(db: Db, env: DeskEnv, userId: string, bizId: string): Promise<string> {
  if (!connectOn(env) || heldForLawyer(env, bizId)) return '';
  const p = (await profOf(db, `user_id=eq.${userId}`))?.[0];
  return p?.connect_ready && p.connect_account && ACCT.test(p.connect_account) ? p.connect_account : '';
}

/** Stripe's own payment page for one client's monthly subscription, on the user's account, with $TRAT's share built in. */
export async function clientCheckout(db: Db, env: DeskEnv, doFetch: Fetch, c: PayClient, service: string): Promise<string | null> {
  const cents = Number(c.price_cents) || 0;
  const acct = await payable(db, env, c.user_id, c.business_id);
  if (!acct || cents < 2000 || c.pay_status === 'active' || c.pay_status === 'past_due') return null;
  const back = `${siteBase(env)}/#/start/${c.intake_token}`;
  const r = await stripe(env, doFetch, 'POST', 'checkout/sessions', form({
    mode: 'subscription',
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][unit_amount]': cents,
    'line_items[0][price_data][recurring][interval]': 'month',
    'line_items[0][price_data][product_data][name]': service.slice(0, 100),
    'line_items[0][quantity]': 1,
    'subscription_data[application_fee_percent]': PLANNED_CUT * 100,
    'subscription_data[metadata][client_id]': c.id,
    'subscription_data[metadata][user_id]': c.user_id,
    'metadata[client_id]': c.id,
    client_reference_id: c.id,
    customer_email: c.facts.email || undefined,
    success_url: back + '?paid=1',
    cancel_url: back,
  }), `client-${c.id}-${cents}-${Math.floor(Date.now() / 600_000)}`, acct);
  return r.ok && typeof r.j.url === 'string' && r.j.url.startsWith('https://checkout.stripe.com/') ? r.j.url : null;
}

/** Ends a client's subscription when the month they paid for runs out. Asked for by the client or by the user. */
export async function endClient(db: Db, env: DeskEnv, doFetch: Fetch, c: PayClient): Promise<'ok' | 'none' | 'failed'> {
  if (!c.pay_subscription || !['active', 'past_due', 'cancelling'].includes(c.pay_status || '')) return 'none';
  const p = (await profOf(db, `user_id=eq.${c.user_id}`))?.[0];
  if (!p?.connect_account || !connectOn(env)) return 'failed';
  const r = await stripe(env, doFetch, 'POST', 'subscriptions/' + encodeURIComponent(c.pay_subscription), form({ cancel_at_period_end: true }), undefined, p.connect_account);
  if (!r.ok) return 'failed';
  await db.patch(`desk_clients?id=eq.${c.id}`, { pay_status: 'cancelling' });
  return 'ok';
}

const metaOf = (o: Record<string, any>): Record<string, any> => o.parent?.subscription_details?.metadata ?? o.subscription_details?.metadata ?? o.metadata ?? {};
const subOf = (o: Record<string, any>): string => { const s = o.parent?.subscription_details?.subscription ?? o.subscription; return typeof s === 'string' ? s : typeof s?.id === 'string' ? s.id : ''; };

/** Stripe's signed notices about connected accounts: who can take payments, which client paid, and who stopped. */
export async function handleConnectWebhook(req: { payload: string; signature: string; nowSec?: number }, env: DeskEnv, doFetch: Fetch, deps: { db?: Db; onLive?: (c: PayClient) => Promise<void> } = {}): Promise<Out> {
  if (!connectOn(env)) return { status: 503, body: { error: 'connect_off' } };
  if (req.payload.length > 300_000) return { status: 413, body: { error: 'too_large' } };
  if (!(await verifyStripe(req.payload, req.signature, env.STRIPE_CONNECT_WEBHOOK_SECRET!, req.nowSec ?? Math.floor(Date.now() / 1000)))) return { status: 400, body: { error: 'bad_signature' } };
  let evt: { type?: string; created?: number; account?: string; data?: { object?: Record<string, any> } };
  try {
    evt = JSON.parse(req.payload);
  } catch {
    return { status: 400, body: { error: 'bad_payload' } };
  }
  const db = deps.db ?? dbFrom(env, doFetch)!;
  const o = evt.data?.object ?? {};
  const acct = String(evt.account || '');
  if (!ACCT.test(acct)) return { status: 200, body: { ignored: true } };
  const owners = await profOf(db, `connect_account=eq.${acct}`);
  if (!owners) return { status: 500, body: { error: 'read_failed' } };
  const owner = owners[0];
  if (!owner) return { status: 200, body: { ignored: true } };
  const saved = (ok: boolean): Out => (ok ? { status: 200, body: { ok: true } } : { status: 500, body: { error: 'save_failed' } });

  if (evt.type === 'account.updated') return saved(await db.patch(`profiles?user_id=eq.${owner.user_id}`, { connect_ready: o.charges_enabled === true }));
  if (evt.type === 'account.application.deauthorized') return saved(await db.patch(`profiles?user_id=eq.${owner.user_id}`, { connect_account: null, connect_ready: false }));

  // Only ever this account owner's own clients, whatever the notice says.
  const clientFor = async (id: string, sub: string): Promise<PayClient | null | 'error'> => {
    const by = UUID.test(id) ? `id=eq.${id}` : /^sub_[A-Za-z0-9]+$/.test(sub) ? `pay_subscription=eq.${sub}` : '';
    if (!by) return null;
    const r = await db.get<PayClient>(`desk_clients?select=*&${by}&user_id=eq.${owner.user_id}`);
    return r === null ? 'error' : r[0] ?? null;
  };
  const at = new Date((Number(evt.created) || 0) * 1000).toISOString();

  if (evt.type === 'checkout.session.completed') {
    const c = await clientFor(String(o.client_reference_id || o.metadata?.client_id || ''), '');
    if (c === 'error') return { status: 500, body: { error: 'read_failed' } };
    if (!c || o.payment_status !== 'paid') return { status: 200, body: { ignored: true } };
    // Paid and every detail filled in: the client goes live by itself.
    const live = !heldForLawyer(env, c.business_id) && parseFacts(c.facts).missing.length === 0 && c.status !== 'live';
    const ok = await db.patch(`desk_clients?id=eq.${c.id}`, { pay_status: 'active', pay_event_at: at, ...(typeof o.customer === 'string' ? { pay_customer: o.customer } : {}), ...(typeof o.subscription === 'string' ? { pay_subscription: o.subscription } : {}), ...(live ? { status: 'live', went_live_at: at } : {}) });
    if (ok && live) await deps.onLive?.({ ...c, status: 'live' });
    return saved(ok);
  }
  if (evt.type === 'invoice.paid' || evt.type === 'invoice.payment_failed') {
    const c = await clientFor(String(metaOf(o).client_id || ''), subOf(o));
    if (c === 'error') return { status: 500, body: { error: 'read_failed' } };
    if (!c) return { status: 200, body: { ignored: true } };
    if (evt.type === 'invoice.payment_failed') return saved(await db.patch(`desk_clients?id=eq.${c.id}&pay_status=eq.active`, { pay_status: 'past_due', pay_event_at: at }));
    const paid = Math.max(0, Math.floor(Number(o.amount_paid) || 0));
    if (paid > 0 && !(await db.post('client_payments?on_conflict=invoice_id', { invoice_id: String(o.id || '').slice(0, 80), user_id: owner.user_id, client_id: c.id, business_id: c.business_id, amount_cents: paid, fee_cents: Math.max(0, Math.floor(Number(o.application_fee_amount) || Math.round(paid * PLANNED_CUT))), currency: String(o.currency || 'usd').slice(0, 3), paid_at: at }, 'resolution=ignore-duplicates,return=minimal'))) return { status: 500, body: { error: 'save_failed' } };
    return saved(await db.patch(`desk_clients?id=eq.${c.id}&pay_status=eq.past_due`, { pay_status: 'active', pay_event_at: at }));
  }
  if (evt.type === 'customer.subscription.updated' || evt.type === 'customer.subscription.deleted') {
    const c = await clientFor(String(o.metadata?.client_id || ''), String(o.id || ''));
    if (c === 'error') return { status: 500, body: { error: 'read_failed' } };
    // An older subscription ending never touches a client who has since started a new one.
    if (!c || (c.pay_subscription && c.pay_subscription !== o.id)) return { status: 200, body: { ignored: true } };
    const over = evt.type === 'customer.subscription.deleted' || ['canceled', 'unpaid', 'incomplete_expired'].includes(String(o.status));
    const status = over ? 'cancelled' : o.cancel_at_period_end || o.cancel_at ? 'cancelling' : o.status === 'past_due' ? 'past_due' : ['active', 'trialing'].includes(String(o.status)) ? 'active' : '';
    if (!status) return { status: 200, body: { ignored: true } };
    // A client who stopped paying is paused, never deleted: their leads stay readable.
    return saved(await db.patch(`desk_clients?id=eq.${c.id}&or=(pay_event_at.is.null,pay_event_at.lte."${at}")`, { pay_status: status, pay_event_at: at, ...(over && c.status === 'live' ? { status: 'paused' } : {}) }));
  }
  return { status: 200, body: { ignored: true } };
}
