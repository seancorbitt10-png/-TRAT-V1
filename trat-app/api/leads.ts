// Vercel serverless function for lead supply and outreach. One file for several routes, because the Hobby plan allows 12 functions.
// GET  /api/leads: enquiries from shop owners passed to the signed-in user.
// POST /api/leads: the public "For shops" form. Off until Supabase's service key is set.
// GET|POST /api/leads?op=unsub&id=…: the unsubscribe link in every email. Public.
// GET ?op=book-slots, POST ?op=book: the public booking page. GET ?op=booking, POST ?op=booking-save|booking-cancel: the user's side.
import { handleLeads, handleShopRequest, type LeadEnv } from '../server/leads.ts';
import { handleUnsub } from '../server/outreach.ts';
import { dbFrom } from '../server/db.ts';
import { resendMailer } from '../server/mail.ts';
import { routeWaiting } from '../server/supply.ts';
import type { DeskEnv } from '../server/env.ts';
import { BOOKING_OPS, handleBooking, type BookingEnv } from '../server/booking.ts';

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const env = () => (globalThis as { process?: { env?: LeadEnv & DeskEnv & BookingEnv } }).process?.env ?? {};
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
  if (op) return json({ error: 'unknown_op' }, 404);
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
  if (op) return json({ error: 'unknown_op' }, 404);
  const e = env();
  const t0 = Date.now();
  // With passing-on switched on, the owner hears from someone right away instead of at the next scheduled run.
  const pass = async () => {
    const db = dbFrom(e, fetch as never);
    if (db) await routeWaiting(db, e, fetch as never, resendMailer(e, fetch as never), Date.now(), () => Date.now() - t0 < 6000);
  };
  const out = await handleShopRequest({ method: 'POST', ip: ipOf(request), body }, e, fetch as never, pass);
  return json(out.body, out.status);
}
