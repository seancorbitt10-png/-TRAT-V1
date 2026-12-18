// Booking the 15-minute call. Operators set their open times; a shop owner picks a slot on the public page
// hellostrat.com/#/book/<slug>. Folded into /api/leads with ?op= because the Hobby plan allows 12 functions.
// Nothing is emailed: the booking shows in the operator's app. Erasable TypeScript only (node tests import it directly).
import type { Fetch, Result } from './provider.ts';
import { verifyUser, type AuthEnv } from './auth.ts';
import { serviceConfig, type UsageEnv } from './usage.ts';
import { BL, cleanPage, openSlots, type BookingPage } from '../src/lib/booking.ts';

export type BookingEnv = AuthEnv & UsageEnv & { BOOKING_PAUSED?: string };

export const BOOK_LIMIT = { perIp: 5, windowMs: 60 * 60 * 1000 };
const ipHits = new Map<string, number[]>();
export const resetBookingLimits = () => ipHits.clear();

const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '');
const EMAIL = /^[^\s@<>(),;:"]{1,64}@[^\s@<>(),;:"]{1,180}\.[a-z]{2,24}$/i;
type Svc = { url: string; key: string };
const head = (s: Svc, extra: Record<string, string> = {}) => ({ apikey: s.key, authorization: 'Bearer ' + s.key, 'content-type': 'application/json', ...extra });

async function get<T>(doFetch: Fetch, s: Svc, path: string): Promise<T[] | null> {
  try {
    const r = await doFetch(s.url + '/rest/v1/' + path, { method: 'GET', headers: head(s), body: undefined as never });
    if (!r.ok) return null;
    const j = await r.json();
    return Array.isArray(j) ? (j as T[]) : null;
  } catch {
    return null;
  }
}

interface PageRow { user_id: string; slug: string; name: string; tz: string; days: number[]; start_min: number; end_min: number; notice_hours: number; enabled: boolean }
const toPage = (r: PageRow): BookingPage => ({ slug: r.slug, name: r.name, tz: r.tz, days: r.days, start: r.start_min, end: r.end_min, notice: r.notice_hours, enabled: r.enabled });
const PAGE_COLS = 'user_id,slug,name,tz,days,start_min,end_min,notice_hours,enabled';

async function pageBySlug(doFetch: Fetch, s: Svc, slug: string): Promise<PageRow | null | 'error'> {
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) return null;
  const rows = await get<PageRow>(doFetch, s, `booking_pages?select=${PAGE_COLS}&slug=eq.${slug}&enabled=is.true`);
  if (!rows) return 'error';
  return rows[0] ?? null;
}
async function takenFor(doFetch: Fetch, s: Svc, userId: string, now: number): Promise<number[] | null> {
  const rows = await get<{ start_at: string }>(doFetch, s, `bookings?select=start_at&page_user=eq.${userId}&status=eq.booked&start_at=gte.${encodeURIComponent(new Date(now).toISOString())}&limit=500`);
  return rows ? rows.map((r) => Date.parse(r.start_at)) : null;
}

/** GET ?op=book-slots&slug=…: the page's name, zone and open slots. Public. */
async function slots(slug: string, env: BookingEnv, doFetch: Fetch, now: number): Promise<Result> {
  const s = serviceConfig(env);
  if (!s || env.BOOKING_PAUSED === '1') return { status: 503, body: { error: 'not_configured' } };
  const row = await pageBySlug(doFetch, s, slug);
  if (row === 'error') return { status: 502, body: { error: 'read_failed' } };
  if (!row) return { status: 404, body: { error: 'not_found' } };
  const taken = await takenFor(doFetch, s, row.user_id, now);
  if (!taken) return { status: 502, body: { error: 'read_failed' } };
  return { status: 200, body: { name: row.name, tz: row.tz, minutes: 15, slots: openSlots(toPage(row), now, taken).map((t) => new Date(t).toISOString()) } };
}

export interface BookInput { slug: string; start: string; name: string; email: string; phone: string; business: string; note: string }
export function parseBook(raw: unknown): BookInput | 'bad_request' | 'spam' {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!o) return 'bad_request';
  if (typeof o.website === 'string' && o.website.trim()) return 'spam';
  const b = { slug: clip(o.slug, 40).toLowerCase(), start: clip(o.start, 40), name: clip(o.name, BL.name), email: clip(o.email, BL.email).toLowerCase(), phone: clip(o.phone, BL.phone).replace(/[^\d+()\-. ]/g, ''), business: clip(o.business, BL.business), note: clip(o.note, BL.note) };
  if (!b.slug || !b.name || !EMAIL.test(b.email) || !Number.isFinite(Date.parse(b.start))) return 'bad_request';
  return b;
}

async function ipHash(ip: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('trat-ip:' + ip));
  return Array.from(new Uint8Array(d).slice(0, 8), (x) => x.toString(16).padStart(2, '0')).join('');
}

/** POST ?op=book: a shop owner takes a slot. Public. The slot must still be open; a database rule stops double booking. */
async function book(ip: string, raw: unknown, env: BookingEnv, doFetch: Fetch, now: number): Promise<Result> {
  const s = serviceConfig(env);
  if (!s || env.BOOKING_PAUSED === '1') return { status: 503, body: { error: 'not_configured' } };
  const recent = (ipHits.get(ip) ?? []).filter((t) => now - t < BOOK_LIMIT.windowMs);
  if (recent.length >= BOOK_LIMIT.perIp) return { status: 429, body: { error: 'rate_limited' } };
  const b = parseBook(raw);
  if (b === 'spam') return { status: 200, body: { ok: true } };
  if (b === 'bad_request') return { status: 400, body: { error: b } };
  recent.push(now);
  ipHits.set(ip, recent);
  const row = await pageBySlug(doFetch, s, b.slug);
  if (row === 'error') return { status: 502, body: { error: 'read_failed' } };
  if (!row) return { status: 404, body: { error: 'not_found' } };
  const taken = await takenFor(doFetch, s, row.user_id, now);
  if (!taken) return { status: 502, body: { error: 'read_failed' } };
  const at = Date.parse(b.start);
  if (!openSlots(toPage(row), now, taken).includes(at)) return { status: 409, body: { error: 'slot_taken' } };
  try {
    const r = await doFetch(s.url + '/rest/v1/bookings', {
      method: 'POST',
      headers: head(s, { prefer: 'return=minimal' }),
      body: JSON.stringify({ page_user: row.user_id, start_at: new Date(at).toISOString(), name: b.name, email: b.email, phone: b.phone, business: b.business, note: b.note, ip_hash: await ipHash(ip) }),
    });
    if (r.status === 409) return { status: 409, body: { error: 'slot_taken' } };
    if (!r.ok) return { status: 502, body: { error: 'save_failed' } };
  } catch {
    return { status: 502, body: { error: 'save_failed' } };
  }
  return { status: 200, body: { ok: true, start: new Date(at).toISOString(), name: row.name, tz: row.tz } };
}

/** GET ?op=booking: the signed-in operator's page and upcoming bookings. */
async function mine(token: string, env: BookingEnv, doFetch: Fetch, now: number): Promise<Result> {
  const s = serviceConfig(env);
  if (!s) return { status: 503, body: { error: 'not_configured' } };
  const u = await verifyUser(env, token, doFetch);
  if (!u) return { status: 401, body: { error: 'sign_in_required' } };
  const rows = await get<PageRow>(doFetch, s, `booking_pages?select=${PAGE_COLS}&user_id=eq.${u.id}`);
  const list = await get<Record<string, string>>(doFetch, s, `bookings?select=id,start_at,name,email,phone,business,note&page_user=eq.${u.id}&status=eq.booked&start_at=gte.${encodeURIComponent(new Date(now - 3600_000).toISOString())}&order=start_at.asc&limit=100`);
  if (!rows || !list) return { status: 502, body: { error: 'read_failed' } };
  return { status: 200, body: { page: rows[0] ? toPage(rows[0]) : null, bookings: list } };
}

/** POST ?op=booking-save: the signed-in operator saves their page. A link someone else uses is refused. */
async function save(token: string, raw: unknown, env: BookingEnv, doFetch: Fetch): Promise<Result> {
  const s = serviceConfig(env);
  if (!s) return { status: 503, body: { error: 'not_configured' } };
  const u = await verifyUser(env, token, doFetch);
  if (!u) return { status: 401, body: { error: 'sign_in_required' } };
  const p = cleanPage(raw);
  if (typeof p === 'string') return { status: 400, body: { error: p } };
  const other = await get<{ user_id: string }>(doFetch, s, `booking_pages?select=user_id&slug=eq.${p.slug}`);
  if (!other) return { status: 502, body: { error: 'save_failed' } };
  if (other.some((r) => r.user_id !== u.id)) return { status: 409, body: { error: 'slug_taken' } };
  try {
    const r = await doFetch(s.url + '/rest/v1/booking_pages?on_conflict=user_id', {
      method: 'POST',
      headers: head(s, { prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ user_id: u.id, slug: p.slug, name: p.name, tz: p.tz, days: p.days, start_min: p.start, end_min: p.end, notice_hours: p.notice, enabled: p.enabled, updated_at: new Date().toISOString() }),
    });
    if (r.status === 409) return { status: 409, body: { error: 'slug_taken' } };
    if (!r.ok) return { status: 502, body: { error: 'save_failed' } };
  } catch {
    return { status: 502, body: { error: 'save_failed' } };
  }
  return { status: 200, body: { ok: true, page: p } };
}

/** POST ?op=booking-cancel: the operator cancels one of their bookings. */
async function cancel(token: string, raw: unknown, env: BookingEnv, doFetch: Fetch): Promise<Result> {
  const s = serviceConfig(env);
  if (!s) return { status: 503, body: { error: 'not_configured' } };
  const u = await verifyUser(env, token, doFetch);
  if (!u) return { status: 401, body: { error: 'sign_in_required' } };
  const id = clip((raw as Record<string, unknown> | null)?.id, 40);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { status: 400, body: { error: 'bad_request' } };
  try {
    const r = await doFetch(s.url + `/rest/v1/bookings?id=eq.${id}&page_user=eq.${u.id}`, { method: 'PATCH', headers: head(s, { prefer: 'return=minimal' }), body: JSON.stringify({ status: 'cancelled' }) });
    if (!r.ok) return { status: 502, body: { error: 'save_failed' } };
  } catch {
    return { status: 502, body: { error: 'save_failed' } };
  }
  return { status: 200, body: { ok: true } };
}

export async function handleBooking(req: { method: string; op: string; token: string; ip: string; query: URLSearchParams; body: unknown; now?: number }, env: BookingEnv, doFetch: Fetch): Promise<Result> {
  const now = req.now ?? Date.now();
  if (req.op === 'book-slots' && req.method === 'GET') return slots(clip(req.query.get('slug'), 40).toLowerCase(), env, doFetch, now);
  if (req.op === 'book' && req.method === 'POST') return book(req.ip || 'unknown', req.body, env, doFetch, now);
  if (req.op === 'booking' && req.method === 'GET') return mine(req.token, env, doFetch, now);
  if (req.op === 'booking-save' && req.method === 'POST') return save(req.token, req.body, env, doFetch);
  if (req.op === 'booking-cancel' && req.method === 'POST') return cancel(req.token, req.body, env, doFetch);
  return { status: 404, body: { error: 'unknown_op' } };
}
export const BOOKING_OPS = ['book-slots', 'book', 'booking', 'booking-save', 'booking-cancel'];
