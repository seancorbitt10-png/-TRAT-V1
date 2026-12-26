// Enquiries. Shop owners ask for one of the services on a public page; $TRAT passes each request to one user, who sees
// it on their Leads page (the passing on is in server/supply.ts). Erasable TypeScript only (node tests import it directly).
import type { Fetch, Result } from './provider.ts';
import { authConfig, verifyUser, type AuthEnv } from './auth.ts';
import { bearer, serviceConfig, type UsageEnv } from './usage.ts';
import { DESK_PROFILES } from '../src/lib/desk.ts';
import { US_STATES } from '../src/lib/campaign.ts';

export type LeadEnv = AuthEnv & UsageEnv & { LEADS_PAUSED?: string };

export interface ShopRequest {
  business_name: string;
  contact_name: string;
  phone: string;
  email: string;
  trade: string;
  area: string;
  message: string;
  /** Which service they asked about, and where they are, so the request can go to a user who runs it there. */
  business_id: string;
  state: string;
  website: string;
  /** Where the visit came from (utm_source or src in the link), and whether that was a paid ad. */
  source: string;
  paid_ad: boolean;
}

export const LL = { perIp: 5, windowMs: 60 * 60 * 1000 };
const ipHits = new Map<string, number[]>();
export const resetLeadLimits = () => ipHits.clear();

const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '');
const EMAIL = /^[^\s@<>()]{1,64}@[^\s@<>()]{1,180}\.[a-z]{2,24}$/i;

/** Checks a request from the public form. Returns the clean request, or an error code. */
export function parseShopRequest(raw: unknown): ShopRequest | 'bad_request' | 'consent_required' | 'contact_required' | 'spam' {
  if (!raw || typeof raw !== 'object') return 'bad_request';
  const b = raw as Record<string, unknown>;
  // A hidden field people never see. Bots fill it in.
  if (typeof b.company_site === 'string' && b.company_site.trim()) return 'spam';
  if (b.consent !== true) return 'consent_required';
  const r: ShopRequest = {
    business_name: clip(b.business_name, 120),
    contact_name: clip(b.contact_name, 80),
    phone: clip(b.phone, 30).replace(/[^\d+()\-. ]/g, ''),
    email: clip(b.email, 200),
    trade: clip(b.trade, 60),
    area: clip(b.area, 120),
    message: clip(b.message, 1000),
    business_id: typeof b.business_id === 'string' && DESK_PROFILES[b.business_id] ? b.business_id : '',
    state: typeof b.state === 'string' && US_STATES[b.state.toUpperCase()] ? b.state.toUpperCase() : '',
    website: clip(b.website, 200),
    source: clip(b.source, 60).toLowerCase().replace(/[^a-z0-9._-]/g, ''),
    paid_ad: b.ad === true,
  };
  if (!r.business_name || !r.contact_name) return 'bad_request';
  if (r.email && !EMAIL.test(r.email)) return 'bad_request';
  if (r.phone.replace(/\D/g, '').length < 10) r.phone = '';
  if (!r.phone && !r.email) return 'contact_required';
  return r;
}

async function ipHash(ip: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('trat-ip:' + ip));
  return Array.from(new Uint8Array(d).slice(0, 8), (x) => x.toString(16).padStart(2, '0')).join('');
}

/** POST /api/leads: public, no sign-in. Saved only with the server's own key; nobody can read it back from here. */
export async function handleShopRequest(req: { method: string; ip: string; body: unknown; now?: number }, env: LeadEnv, doFetch: Fetch, onSaved?: () => Promise<unknown>): Promise<Result> {
  if (req.method !== 'POST') return { status: 405, body: { error: 'method_not_allowed' } };
  if (env.LEADS_PAUSED === '1') return { status: 503, body: { error: 'paused' } };
  const svc = serviceConfig(env);
  if (!svc) return { status: 503, body: { error: 'not_configured' } };
  const now = req.now ?? Date.now();
  const recent = (ipHits.get(req.ip || 'unknown') ?? []).filter((t) => now - t < LL.windowMs);
  if (recent.length >= LL.perIp) return { status: 429, body: { error: 'rate_limited' } };
  const p = parseShopRequest(req.body);
  // Spam gets the same answer as a real request, so bots learn nothing. It is never saved.
  if (p === 'spam') return { status: 200, body: { reply: 'ok' } };
  if (typeof p === 'string') return { status: 400, body: { error: p } };
  recent.push(now);
  ipHits.set(req.ip || 'unknown', recent);
  const row = { ...p, consent_at: new Date(now).toISOString(), ip_hash: await ipHash(req.ip || 'unknown') };
  const { business_id: _b, state: _s, website: _w, source: _o, paid_ad: _a, ...older } = row;
  const put = (body: Record<string, unknown>) => doFetch(svc.url + '/rest/v1/shop_requests', { method: 'POST', headers: { apikey: svc.key, ...bearer(svc.key), 'content-type': 'application/json', prefer: 'return=minimal' }, body: JSON.stringify(body) });
  try {
    let r = await put(row);
    // Before the database update is run, the newer columns are missing. The request is still saved.
    if (r.status === 400) r = await put(older);
    if (!r.ok) return { status: 502, body: { error: 'save_failed' } };
  } catch {
    return { status: 502, body: { error: 'save_failed' } };
  }
  await onSaved?.().catch(() => undefined);
  return { status: 200, body: { reply: 'ok' } };
}

export interface Lead extends ShopRequest {
  id: string;
  created_at: string;
  status: string;
  instance_id: string;
  assigned_at: string;
  price_cents: number;
  report: string;
  credited_at: string | null;
}

/** GET /api/leads: the requests passed to the signed-in user. Only rows assigned to that user's verified id. */
export async function handleLeads(req: { method: string; token?: string }, env: LeadEnv, doFetch: Fetch): Promise<{ status: number; body: { leads?: Lead[]; error?: string } }> {
  if (req.method !== 'GET') return { status: 405, body: { error: 'method_not_allowed' } };
  const cfg = authConfig(env);
  if (!cfg) return { status: 503, body: { error: 'not_configured' } };
  const u = await verifyUser(env, req.token ?? '', doFetch);
  if (!u) return { status: 401, body: { error: 'sign_in_required' } };
  try {
    const q = 'select=*&assigned_to=eq.' + encodeURIComponent(u.id) + '&order=created_at.desc&limit=100';
    // Read with the server's own key, because the database lets no browser near this table. The filter above is the verified user's id.
    const svc = serviceConfig(env);
    const headers = svc ? { apikey: svc.key, ...bearer(svc.key) } : { apikey: cfg.anon, authorization: 'Bearer ' + req.token };
    const r = await doFetch((svc?.url ?? cfg.url) + '/rest/v1/shop_requests?' + q, { method: 'GET', headers, body: undefined as never });
    if (!r.ok) return { status: 502, body: { error: 'read_failed' } };
    const rows = (await r.json()) as Lead[];
    return { status: 200, body: { leads: (Array.isArray(rows) ? rows : []).slice(0, 100).map(({ ip_hash: _ip, ...l }: Lead & { ip_hash?: string }) => l) } };
  } catch {
    return { status: 502, body: { error: 'read_failed' } };
  }
}
