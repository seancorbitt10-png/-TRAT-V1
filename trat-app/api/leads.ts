// Vercel serverless function for lead supply and outreach. One file for several routes, because the Hobby plan allows 12 functions.
// GET  /api/leads: shop requests passed to the signed-in operator.
// POST /api/leads: the public "For shops" form. Off until Supabase's service key is set.
// GET  /api/leads?op=outreach-status, POST /api/leads?op=outreach-send: cold email, off until a sender is connected.
// GET|POST /api/leads?op=unsub&id=…: the unsubscribe link in every email. Public.
// GET ?op=book-slots, POST ?op=book: the public booking page. GET ?op=booking, POST ?op=booking-save|booking-cancel: the operator's side.
import { handleLeads, handleShopRequest, type LeadEnv } from '../server/leads.ts';
import { handleOutreach, handleUnsub, type OutreachEnv } from '../server/outreach.ts';
import { BOOKING_OPS, handleBooking, type BookingEnv } from '../server/booking.ts';

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const env = () => (globalThis as { process?: { env?: LeadEnv & OutreachEnv & BookingEnv } }).process?.env ?? {};
const tokenOf = (request: Request) => (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
const opOf = (request: Request) => new URL(request.url).searchParams.get('op') || '';
const ipOf = (request: Request) => (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
const booking = async (request: Request, op: string, body: unknown) => {
  const out = await handleBooking({ method: request.method, op, token: tokenOf(request), ip: ipOf(request), query: new URL(request.url).searchParams, body }, env(), fetch as never);
  return json(out.body, out.status);
};

async function unsub(request: Request): Promise<Response> {
  const id = new URL(request.url).searchParams.get('id') || '';
  const out = await handleUnsub({ method: request.method, id }, env(), fetch as never);
  return new Response(out.html, { status: out.status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

export async function GET(request: Request): Promise<Response> {
  const op = opOf(request);
  if (op === 'unsub') return unsub(request);
  if (BOOKING_OPS.includes(op)) return booking(request, op, null);
  if (op) {
    const out = await handleOutreach({ method: 'GET', op, token: tokenOf(request), body: null }, env(), fetch as never);
    return json(out.body, out.status);
  }
  const out = await handleLeads({ method: 'GET', token: tokenOf(request) }, env(), fetch as never);
  return json(out.body, out.status);
}

export async function POST(request: Request): Promise<Response> {
  const op = opOf(request);
  if (op === 'unsub') return unsub(request);
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  if (BOOKING_OPS.includes(op)) return booking(request, op, body);
  if (op) {
    const out = await handleOutreach({ method: 'POST', op, token: tokenOf(request), body }, env(), fetch as never);
    return json(out.body, out.status);
  }
  const out = await handleShopRequest({ method: 'POST', ip: ipOf(request), body }, env(), fetch as never);
  return json(out.body, out.status);
}
