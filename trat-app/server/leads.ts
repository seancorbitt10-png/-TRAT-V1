// Lead supply. Home-service shops ask $TRAT for missed-call help on the public "For shops" page; $TRAT passes each
// request to one operator, who sees it on their Leads page. Erasable TypeScript only (node tests import it directly).
import type { Fetch, Result } from './provider.ts';
import { authConfig, verifyUser, type AuthEnv } from './auth.ts';
import { serviceConfig, type UsageEnv } from './usage.ts';

export type LeadEnv = AuthEnv & UsageEnv & { LEADS_PAUSED?: string };

export interface ShopRequest {
  business_name: string;
  contact_name: string;
  phone: string;
  email: string;
  trade: string;
  area: string;
  message: string;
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

/** POST /api/shop-request: public, no sign-in. Saved only with the server's own key; nobody can read it back from here. */
export async function handleShopRequest(req: { method: string; ip: string; body: unknown; now?: number }, env: LeadEnv, doFetch: Fetch): Promise<Result> {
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
  try {
    const r = await doFetch(svc.url + '/rest/v1/shop_requests', {
      method: 'POST',
      headers: { apikey: svc.key, authorization: 'Bearer ' + svc.key, 'content-type': 'application/json', prefer: 'return=minimal' },
      body: JSON.stringify({ ...p, consent_at: new Date(now).toISOString(), ip_hash: await ipHash(req.ip || 'unknown') }),
    });
    if (!r.ok) return { status: 502, body: { error: 'save_failed' } };
  } catch {
    return { status: 502, body: { error: 'save_failed' } };
  }
  return { status: 200, body: { reply: 'ok' } };
}

export interface Lead extends ShopRequest {
  id: string;
  created_at: string;
  status: string;
}

/** GET /api/leads: the requests passed to the signed-in operator. Row-level security in the database does the filtering too. */
export async function handleLeads(req: { method: string; token?: string }, env: LeadEnv, doFetch: Fetch): Promise<{ status: number; body: { leads?: Lead[]; error?: string } }> {
  if (req.method !== 'GET') return { status: 405, body: { error: 'method_not_allowed' } };
  const cfg = authConfig(env);
  if (!cfg) return { status: 503, body: { error: 'not_configured' } };
  const u = await verifyUser(env, req.token ?? '', doFetch);
  if (!u) return { status: 401, body: { error: 'sign_in_required' } };
  try {
    const q = 'select=id,created_at,status,business_name,contact_name,phone,email,trade,area,message&assigned_to=eq.' + encodeURIComponent(u.id) + '&order=created_at.desc&limit=100';
    const r = await doFetch(cfg.url + '/rest/v1/shop_requests?' + q, { method: 'GET', headers: { apikey: cfg.anon, authorization: 'Bearer ' + req.token }, body: undefined as never });
    if (!r.ok) return { status: 502, body: { error: 'read_failed' } };
    const rows = (await r.json()) as Lead[];
    return { status: 200, body: { leads: Array.isArray(rows) ? rows.slice(0, 100) : [] } };
  } catch {
    return { status: 502, body: { error: 'read_failed' } };
  }
}
