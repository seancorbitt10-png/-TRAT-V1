// Vercel serverless function for the AI desk. One file for several routes, because the Hobby plan allows 12 functions.
// Signed in: GET ?op=desk|stats|connect, POST ?op=client-save|client-remove|lead-status|test-lead|signup-link|seq-approve|
//   reply-send|reply-close|connect-start|copy-save|copy-switch|copy-inboxes|copy-remove|campaign-draft|campaign-approve|lead-report|find|queue-add
// The site owner (ADMIN_EMAILS): GET ?op=admin, POST ?op=admin-inboxes|admin-inbox|admin-pool|admin-request
// Public: POST ?op=lead&k=… (a client's lead webhook), GET|POST ?op=intake (the client sign-up form), GET|POST ?op=unsub&u=…
// Resend: POST ?op=inbound (signed webhook for received email). Stripe: POST ?op=connect-webhook (signed notices about clients' payments).
// Vercel cron, or the database's own schedule: GET ?op=tick (follow-ups, replies, scheduled cold email, enquiries).
import { deskUnsubscribe, handleConnectWebhook, handleDesk, inbound, tick, type DeskEnv } from '../server/desk.ts';

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const env = () => (globalThis as { process?: { env?: DeskEnv } }).process?.env ?? {};
const tokenOf = (request: Request) => (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
const q = (request: Request) => new URL(request.url).searchParams;

async function unsub(request: Request): Promise<Response> {
  const out = await deskUnsubscribe({ method: request.method, u: q(request).get('u') || '' }, env(), fetch as never);
  return new Response(out.html, { status: out.status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

export async function GET(request: Request): Promise<Response> {
  const op = q(request).get('op') || '';
  if (op === 'unsub') return unsub(request);
  if (op === 'tick') {
    // Only a caller with the secret (Vercel's cron, or the database's schedule) can start the run.
    const e = env();
    if (!e.CRON_SECRET || tokenOf(request) !== e.CRON_SECRET) return json({ error: 'not_allowed' }, 401);
    const out = await tick(e, fetch as never);
    return json(out.body, out.status);
  }
  const out = await handleDesk({ method: 'GET', op, token: tokenOf(request), body: null, query: q(request) }, env(), fetch as never);
  return json(out.body, out.status);
}

export async function POST(request: Request): Promise<Response> {
  const op = q(request).get('op') || '';
  if (op === 'unsub') return unsub(request);
  if (op === 'inbound') {
    // The signature covers the exact bytes Resend sent, so the body is read as text.
    const payload = await request.text();
    const h = request.headers;
    const out = await inbound({ payload, svix: { id: h.get('svix-id') || '', ts: h.get('svix-timestamp') || '', sig: h.get('svix-signature') || '' } }, env(), fetch as never);
    return json(out.body, out.status);
  }
  if (op === 'connect-webhook') {
    const payload = await request.text();
    const out = await handleConnectWebhook({ payload, signature: request.headers.get('stripe-signature') || '' }, env(), fetch as never);
    return json(out.body, out.status);
  }
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const out = await handleDesk({ method: 'POST', op, token: tokenOf(request), body, query: q(request), ip: (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() }, env(), fetch as never);
  return json(out.body, out.status);
}
