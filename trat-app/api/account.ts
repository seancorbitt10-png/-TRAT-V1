// Vercel serverless function for the account. One file for several routes, because the Hobby plan allows 12 functions.
// DELETE /api/account: deletes the signed-in person's account and data. Off without the service-role key.
// GET and POST ?op=state: the person's own saved data, for a database that lets no browser in yet.
// GET ?op=billing, POST ?op=checkout|portal: plans and payment through Stripe. Off until Stripe keys are added.
// POST ?op=stripe-webhook: Stripe's signed notices; the only place a plan changes.
import { handleDeleteAccount, handleState } from '../server/account.ts';
import { handleBilling, handleStripeWebhook, type BillingEnv } from '../server/billing.ts';

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const env = () => (globalThis as { process?: { env?: BillingEnv } }).process?.env ?? {};
const tokenOf = (request: Request) => (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
const opOf = (request: Request) => new URL(request.url).searchParams.get('op') || '';

export async function DELETE(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const out = await handleDeleteAccount({ method: 'DELETE', token: tokenOf(request), body }, env(), fetch as never);
  return json(out.body, out.status);
}

export async function GET(request: Request): Promise<Response> {
  if (opOf(request) === 'state') {
    const s = await handleState({ method: 'GET', token: tokenOf(request), body: null }, env(), fetch as never);
    return json(s.body, s.status);
  }
  const out = await handleBilling({ method: 'GET', op: opOf(request), token: tokenOf(request), body: null }, env(), fetch as never);
  return json(out.body, out.status);
}

export async function POST(request: Request): Promise<Response> {
  const op = opOf(request);
  if (op === 'stripe-webhook') {
    // The signature covers the exact bytes Stripe sent, so the body is read as text, never re-encoded.
    const payload = await request.text();
    const out = await handleStripeWebhook({ payload, signature: request.headers.get('stripe-signature') || '' }, env(), fetch as never);
    return json(out.body, out.status);
  }
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  if (op === 'state') {
    const s = await handleState({ method: 'POST', token: tokenOf(request), body }, env(), fetch as never);
    return json(s.body, s.status);
  }
  const out = await handleBilling({ method: 'POST', op, token: tokenOf(request), body }, env(), fetch as never);
  return json(out.body, out.status);
}
