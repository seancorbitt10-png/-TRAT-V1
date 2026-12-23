// Plans and payment through Stripe. Off until the site owner adds Stripe keys and price ids. Prices live in Stripe;
// the app's own numbers (src/lib/pricing.ts) are placeholders. The plan a person has is written only here, from
// Stripe's signed webhook, into profiles.plan with the server's key. The browser never decides it.
// Folded into /api/account with ?op= because the Hobby plan allows 12 functions. Erasable TypeScript only.
import type { Fetch } from './provider.ts';
import { verifyUser, type AuthEnv } from './auth.ts';
import { serviceConfig, type UsageEnv } from './usage.ts';
import { PREVIEW_BUSINESSES } from '../src/lib/pricing.ts';

export type BillingEnv = AuthEnv & UsageEnv & {
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_PRICE_GO?: string;
  STRIPE_PRICE_PLUS?: string;
  STRIPE_PRICE_PRO?: string;
  /** The monthly price per business (one Stripe price, bought in quantity: one per business copy). */
  STRIPE_PRICE_BUSINESS?: string;
  PUBLIC_URL?: string;
};
type Out = { status: number; body: Record<string, unknown> };
export const PAID = ['go', 'plus', 'pro'] as const;
export type Paid = (typeof PAID)[number];

const priceFor = (env: BillingEnv, p: Paid) => (p === 'go' ? env.STRIPE_PRICE_GO : p === 'plus' ? env.STRIPE_PRICE_PLUS : env.STRIPE_PRICE_PRO) || '';
export function planForPrice(env: BillingEnv, price: string): Paid | null {
  if (!price) return null;
  return PAID.find((p) => priceFor(env, p) === price) ?? null;
}
export const billingOn = (env: BillingEnv) => !!(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET && serviceConfig(env) && (env.STRIPE_PRICE_BUSINESS || PAID.some((p) => priceFor(env, p))));
export const perBusiness = (env: BillingEnv) => billingOn(env) && !!env.STRIPE_PRICE_BUSINESS;

/**
 * How many business copies this person may run. With per-business billing on, it is what they pay for (written only by
 * Stripe's webhook). Without it, a small preview allowance so the site can be tried. Null when it could not be read.
 */
export async function entitlement(env: BillingEnv, doFetch: Fetch, userId: string): Promise<number | null> {
  if (!perBusiness(env)) return PREVIEW_BUSINESSES;
  const s = serviceConfig(env)!;
  try {
    const r = await doFetch(`${s.url}/rest/v1/profiles?select=paid_businesses&user_id=eq.${userId}`, { method: 'GET', headers: { apikey: s.key, authorization: 'Bearer ' + s.key }, body: undefined as never });
    if (!r.ok) return null;
    const rows = (await r.json()) as { paid_businesses?: number }[];
    const n = Number(rows?.[0]?.paid_businesses ?? 0);
    return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), 100) : 0;
  } catch {
    return null;
  }
}
const base = (env: BillingEnv) => (env.PUBLIC_URL || 'https://hellostrat.com').replace(/\/+$/, '');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Stripe takes form-encoded bodies with bracketed keys. */
export function form(o: Record<string, string | number | boolean | undefined>): string {
  return Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(String(v))).join('&');
}
async function stripe(env: BillingEnv, doFetch: Fetch, method: string, path: string, body?: string, idem?: string): Promise<{ ok: boolean; j: Record<string, any> }> {
  try {
    const r = await doFetch('https://api.stripe.com/v1/' + path, { method, headers: { authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, 'content-type': 'application/x-www-form-urlencoded', ...(idem ? { 'idempotency-key': idem } : {}) }, body: body as never });
    return { ok: r.ok, j: ((await r.json().catch(() => ({}))) as Record<string, any>) ?? {} };
  } catch {
    return { ok: false, j: {} };
  }
}

interface Profile { plan: string; stripe_customer: string | null; stripe_subscription: string | null; billing_status: string | null; paid_businesses?: number }
async function profile(env: BillingEnv, doFetch: Fetch, userId: string): Promise<Profile | null> {
  const s = serviceConfig(env)!;
  try {
    const r = await doFetch(`${s.url}/rest/v1/profiles?select=plan,stripe_customer,stripe_subscription,billing_status,paid_businesses&user_id=eq.${userId}`, { method: 'GET', headers: { apikey: s.key, authorization: 'Bearer ' + s.key }, body: undefined as never });
    if (!r.ok) return null;
    const rows = (await r.json()) as Profile[];
    return Array.isArray(rows) && rows[0] ? rows[0] : null;
  } catch {
    return null;
  }
}
async function patchProfile(env: BillingEnv, doFetch: Fetch, filter: string, patch: Record<string, unknown>): Promise<boolean> {
  const s = serviceConfig(env)!;
  try {
    const r = await doFetch(`${s.url}/rest/v1/profiles?${filter}`, { method: 'PATCH', headers: { apikey: s.key, authorization: 'Bearer ' + s.key, 'content-type': 'application/json', prefer: 'return=minimal' }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }) });
    return r.ok;
  } catch {
    return false;
  }
}

/** GET ?op=billing: whether billing is on, which plans can be bought, and this person's plan. */
async function status(token: string, env: BillingEnv, doFetch: Fetch): Promise<Out> {
  const on = billingOn(env);
  if (!on) return { status: 200, body: { enabled: false } };
  const u = await verifyUser(env, token, doFetch);
  if (!u) return { status: 401, body: { error: 'sign_in_required' } };
  const p = await profile(env, doFetch, u.id);
  if (!p) return { status: 503, body: { error: 'read_failed' } };
  return { status: 200, body: { enabled: true, perBusiness: perBusiness(env), owned: Number(p.paid_businesses ?? 0), plans: PAID.filter((x) => priceFor(env, x)), plan: p.plan, status: p.billing_status || '', subscribed: !!p.stripe_subscription && ['active', 'trialing', 'past_due'].includes(p.billing_status || '') } };
}

const liveSub = (p: Profile) => !!p.stripe_subscription && ['active', 'trialing', 'past_due'].includes(p.billing_status || '');

/**
 * POST ?op=buy: one more business. With no subscription yet, a Stripe Checkout page for the first one. With one,
 * the quantity goes up by one and Stripe charges the prorated difference on the saved card, which the person
 * confirmed in the app. The new copy unlocks only when Stripe's webhook raises paid_businesses.
 * POST ?op=release: one fewer, down to one (cancelling the last goes through the billing portal).
 */
async function changeBusinesses(token: string, delta: 1 | -1, env: BillingEnv, doFetch: Fetch): Promise<Out> {
  if (!perBusiness(env)) return { status: 503, body: { error: 'billing_off' } };
  const u = await verifyUser(env, token, doFetch);
  if (!u) return { status: 401, body: { error: 'sign_in_required' } };
  const p = await profile(env, doFetch, u.id);
  if (!p) return { status: 503, body: { error: 'read_failed' } };
  if (!liveSub(p)) {
    if (delta < 0) return { status: 409, body: { error: 'no_subscription' } };
    const r = await stripe(env, doFetch, 'POST', 'checkout/sessions', form({
      mode: 'subscription',
      'line_items[0][price]': env.STRIPE_PRICE_BUSINESS,
      'line_items[0][quantity]': 1,
      client_reference_id: u.id,
      customer: p.stripe_customer || undefined,
      customer_email: p.stripe_customer ? undefined : u.email,
      'metadata[user_id]': u.id,
      'subscription_data[metadata][user_id]': u.id,
      success_url: base(env) + '/#/businesses?billing=done',
      cancel_url: base(env) + '/#/businesses?billing=cancelled',
    }), `checkout-biz-${u.id}-${Math.floor(Date.now() / 600_000)}`);
    if (!r.ok || typeof r.j.url !== 'string' || !r.j.url.startsWith('https://checkout.stripe.com/')) return { status: 502, body: { error: 'stripe_error' } };
    return { status: 200, body: { url: r.j.url } };
  }
  const sub = await stripe(env, doFetch, 'GET', 'subscriptions/' + encodeURIComponent(p.stripe_subscription!));
  const item = (sub.j?.items?.data ?? []).find((i: Record<string, any>) => i?.price?.id === env.STRIPE_PRICE_BUSINESS);
  if (!sub.ok || !item?.id) return { status: 502, body: { error: 'stripe_error' } };
  const qty = Number(item.quantity) || 1;
  if (delta < 0 && qty <= 1) return { status: 409, body: { error: 'use_portal' } };
  const r = await stripe(env, doFetch, 'POST', 'subscription_items/' + encodeURIComponent(item.id), form({ quantity: qty + delta, proration_behavior: delta > 0 ? 'always_invoice' : 'create_prorations', payment_behavior: 'error_if_incomplete' }), `qty-${u.id}-${qty}-${delta}`);
  if (!r.ok) return { status: 402, body: { error: 'payment_failed' } };
  return { status: 200, body: { ok: true, quantity: qty + delta } };
}

/** POST ?op=checkout {plan}: a Stripe Checkout page for a new subscription. Payment happens on Stripe's page. */
async function checkout(token: string, body: unknown, env: BillingEnv, doFetch: Fetch): Promise<Out> {
  if (!billingOn(env)) return { status: 503, body: { error: 'billing_off' } };
  const u = await verifyUser(env, token, doFetch);
  if (!u) return { status: 401, body: { error: 'sign_in_required' } };
  const plan = (body as { plan?: unknown } | null)?.plan;
  if (!PAID.includes(plan as Paid) || !priceFor(env, plan as Paid)) return { status: 400, body: { error: 'bad_plan' } };
  const p = await profile(env, doFetch, u.id);
  if (!p) return { status: 503, body: { error: 'read_failed' } };
  // A second subscription would charge twice. Changing plans goes through the billing portal.
  if (p.stripe_subscription && ['active', 'trialing', 'past_due'].includes(p.billing_status || '')) return { status: 409, body: { error: 'already_subscribed' } };
  const r = await stripe(env, doFetch, 'POST', 'checkout/sessions', form({
    mode: 'subscription',
    'line_items[0][price]': priceFor(env, plan as Paid),
    'line_items[0][quantity]': 1,
    client_reference_id: u.id,
    customer: p.stripe_customer || undefined,
    customer_email: p.stripe_customer ? undefined : u.email,
    'metadata[user_id]': u.id,
    'subscription_data[metadata][user_id]': u.id,
    success_url: base(env) + '/#/settings?billing=done',
    cancel_url: base(env) + '/#/settings?billing=cancelled',
  }), `checkout-${u.id}-${plan}-${Math.floor(Date.now() / 600_000)}`); // a double click within 10 minutes gets the same page, not a second subscription
  if (!r.ok || typeof r.j.url !== 'string' || !r.j.url.startsWith('https://checkout.stripe.com/')) return { status: 502, body: { error: 'stripe_error' } };
  return { status: 200, body: { url: r.j.url } };
}

/** POST ?op=portal: Stripe's own page to change plan, update the card, see invoices or cancel. */
async function portal(token: string, env: BillingEnv, doFetch: Fetch): Promise<Out> {
  if (!billingOn(env)) return { status: 503, body: { error: 'billing_off' } };
  const u = await verifyUser(env, token, doFetch);
  if (!u) return { status: 401, body: { error: 'sign_in_required' } };
  const p = await profile(env, doFetch, u.id);
  if (!p) return { status: 503, body: { error: 'read_failed' } };
  if (!p.stripe_customer) return { status: 404, body: { error: 'no_customer' } };
  const r = await stripe(env, doFetch, 'POST', 'billing_portal/sessions', form({ customer: p.stripe_customer, return_url: base(env) + '/#/settings' }));
  if (!r.ok || typeof r.j.url !== 'string' || !r.j.url.startsWith('https://billing.stripe.com/')) return { status: 502, body: { error: 'stripe_error' } };
  return { status: 200, body: { url: r.j.url } };
}

const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
/** Checks Stripe's signature header against the raw body. Rejects anything older than five minutes. */
export async function verifyStripe(payload: string, header: string, secret: string, nowSec: number, toleranceSec = 300): Promise<boolean> {
  if (!header || !secret) return false;
  const parts = header.split(',').map((x) => x.trim().split('='));
  const t = Number(parts.find(([k]) => k === 't')?.[1]);
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!Number.isFinite(t) || !sigs.length || Math.abs(nowSec - t) > toleranceSec) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`)));
  // Compare every character so timing reveals nothing.
  return sigs.some((s) => {
    if (typeof s !== 'string' || s.length !== want.length) return false;
    let d = 0;
    for (let i = 0; i < s.length; i++) d |= s.charCodeAt(i) ^ want.charCodeAt(i);
    return d === 0;
  });
}

/** POST ?op=stripe-webhook: Stripe tells us about payments. The only place a plan is ever raised or lowered. */
export async function handleStripeWebhook(req: { payload: string; signature: string; nowSec?: number }, env: BillingEnv, doFetch: Fetch, log: (l: Record<string, unknown>) => void = (l) => console.log(JSON.stringify({ kind: 'trat_billing', ...l }))): Promise<Out> {
  if (!billingOn(env)) return { status: 503, body: { error: 'billing_off' } };
  if (req.payload.length > 200_000) return { status: 413, body: { error: 'too_large' } };
  const ok = await verifyStripe(req.payload, req.signature, env.STRIPE_WEBHOOK_SECRET!, req.nowSec ?? Math.floor(Date.now() / 1000));
  if (!ok) return { status: 400, body: { error: 'bad_signature' } };
  let evt: { type?: string; created?: number; data?: { object?: Record<string, any> } };
  try {
    evt = JSON.parse(req.payload);
  } catch {
    return { status: 400, body: { error: 'bad_payload' } };
  }
  const o = evt.data?.object ?? {};
  const at = new Date((Number(evt.created) || 0) * 1000).toISOString();
  // Events can arrive out of order; an older one never overwrites a newer one.
  const newer = `or(billing_event_at.is.null,billing_event_at.lte."${at}")`;
  if (evt.type === 'checkout.session.completed') {
    const user = String(o.client_reference_id || o.metadata?.user_id || '');
    if (!UUID.test(user) || typeof o.customer !== 'string') return { status: 200, body: { ignored: true } };
    const saved = await patchProfile(env, doFetch, `user_id=eq.${user}`, { stripe_customer: o.customer, ...(typeof o.subscription === 'string' ? { stripe_subscription: o.subscription } : {}) });
    log({ evt: evt.type, ok: saved });
    return saved ? { status: 200, body: { ok: true } } : { status: 500, body: { error: 'save_failed' } };
  }
  if (evt.type === 'customer.subscription.created' || evt.type === 'customer.subscription.updated' || evt.type === 'customer.subscription.deleted') {
    const user = String(o.metadata?.user_id || '');
    const customer = typeof o.customer === 'string' ? o.customer : '';
    const items = (o.items?.data ?? []) as Record<string, any>[];
    const bizItem = env.STRIPE_PRICE_BUSINESS ? items.find((i) => i?.price?.id === env.STRIPE_PRICE_BUSINESS) : undefined;
    const price = String(bizItem?.price?.id || items[0]?.price?.id || '');
    const live = evt.type !== 'customer.subscription.deleted' && ['active', 'trialing', 'past_due'].includes(String(o.status));
    // Per-business billing keeps the old plan field at "go" while anything is paid, so older checks keep working.
    const plan = live ? (bizItem ? 'go' : planForPrice(env, price)) : null;
    const paidBusinesses = live && bizItem ? Math.max(0, Math.min(100, Math.floor(Number(bizItem.quantity) || 0))) : 0;
    if (live && !plan) {
      log({ evt: evt.type, ok: false, reason: 'unknown_price' });
      return { status: 200, body: { ignored: true } };
    }
    const filter = UUID.test(user) ? `user_id=eq.${user}` : customer ? `stripe_customer=eq.${encodeURIComponent(customer)}` : '';
    if (!filter) return { status: 200, body: { ignored: true } };
    // An ended subscription lowers the plan only if it is the one on file, never a newer one that replaced it.
    const sub = String(o.id || '').replace(/[^A-Za-z0-9_]/g, '');
    const same = live ? '' : `,or(stripe_subscription.is.null,stripe_subscription.eq.${sub})`;
    const saved = await patchProfile(env, doFetch, `${filter}&and=${encodeURIComponent(`(${newer}${same})`)}`, { plan: plan ?? 'free', paid_businesses: paidBusinesses, billing_status: String(o.status || 'canceled').slice(0, 30), billing_event_at: at, stripe_subscription: live ? sub : null, ...(customer ? { stripe_customer: customer } : {}) });
    log({ evt: evt.type, ok: saved, plan: plan ?? 'free' });
    return saved ? { status: 200, body: { ok: true } } : { status: 500, body: { error: 'save_failed' } };
  }
  return { status: 200, body: { ignored: true } };
}

/** Called before an account is deleted, so nobody keeps paying for an account that is gone. */
export async function cancelBeforeDelete(env: BillingEnv, doFetch: Fetch, userId: string): Promise<'none' | 'cancelled' | 'failed'> {
  if (!env.STRIPE_SECRET_KEY || !serviceConfig(env)) return 'none';
  const p = await profile(env, doFetch, userId);
  if (!p) return 'failed';
  if (!p.stripe_subscription) return 'none';
  const r = await stripe(env, doFetch, 'DELETE', 'subscriptions/' + encodeURIComponent(p.stripe_subscription));
  return r.ok || r.j?.error?.code === 'resource_missing' ? 'cancelled' : 'failed';
}

export async function handleBilling(req: { method: string; op: string; token: string; body: unknown }, env: BillingEnv, doFetch: Fetch): Promise<Out> {
  if (req.op === 'billing' && req.method === 'GET') return status(req.token, env, doFetch);
  if (req.op === 'checkout' && req.method === 'POST') return checkout(req.token, req.body, env, doFetch);
  if (req.op === 'portal' && req.method === 'POST') return portal(req.token, env, doFetch);
  if (req.op === 'buy' && req.method === 'POST') return changeBusinesses(req.token, 1, env, doFetch);
  if (req.op === 'release' && req.method === 'POST') return changeBusinesses(req.token, -1, env, doFetch);
  return { status: 404, body: { error: 'unknown_op' } };
}
