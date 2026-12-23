// Prospect finding: search public business listings by category and place.
// A ProspectSource returns only what the source itself provides (name, public website, phone, address) plus the
// source's terms note. Nothing is invented. The Google Places source stays OFF until GOOGLE_PLACES_API_KEY is set,
// and makes no network call without it. Erasable TypeScript only.
import type { Fetch } from './provider.ts';
import { authConfig, verifyUser, type AuthEnv } from './auth.ts';
import { dailyCap, serviceConfig, usageStore, type UsageEnv, type UsageStore } from './usage.ts';
import { entitlement, type BillingEnv } from './billing.ts';
import { BUSINESS_CAPS } from '../src/lib/pricing.ts';
import { CLAIM_DAYS, prospectKey } from './claims.ts';

type Svc = { url: string; key: string };
async function svcRows<T>(doFetch: Fetch, s: Svc, path: string): Promise<T[] | null> {
  try {
    const r = await doFetch(s.url + '/rest/v1/' + path, { method: 'GET', headers: { apikey: s.key, authorization: 'Bearer ' + s.key }, body: undefined as never });
    if (!r.ok) return null;
    const j = await r.json();
    return Array.isArray(j) ? (j as T[]) : null;
  } catch {
    return null;
  }
}
async function svcPost(doFetch: Fetch, s: Svc, table: string, row: Record<string, unknown>): Promise<void> {
  try {
    await doFetch(s.url + '/rest/v1/' + table, { method: 'POST', headers: { apikey: s.key, authorization: 'Bearer ' + s.key, 'content-type': 'application/json', prefer: 'return=minimal' }, body: JSON.stringify(row) });
  } catch {
    /* counted best effort; the cap check above already ran */
  }
}

export interface Prospect {
  name: string;
  website?: string;
  phone?: string;
  address?: string;
  /** Google's id for the place, kept so the same shop isn't added twice. */
  placeId?: string;
  rating?: number;
  reviews?: number;
  /** The listing's opening hours, one line per day, as the source gives them. */
  hours?: string[];
  /** 0 to 100: how well the shop fits, guessed from the listing alone. */
  fit?: number;
  /** Why it got that score, in plain words. */
  why?: string[];
  /** Another operator of the same business is already working this one. */
  taken?: boolean;
}
export interface ProspectResult {
  source: string;
  prospects: Prospect[];
  /** What the source's terms allow, in plain words, shown with the results. */
  terms: string;
}
export interface ProspectSource {
  id: string;
  search(q: { category: string; place: string }, doFetch: Fetch): Promise<ProspectResult | 'error'>;
}
export interface ProspectEnv extends AuthEnv, UsageEnv, BillingEnv {
  GOOGLE_PLACES_API_KEY?: string;
  AGENT_PAUSED?: string;
}

/** Shown with every result. Reminders, not legal advice. */
export const COMPLIANCE = [
  'Only contact businesses, using their public business details.',
  'Email: follow CAN-SPAM (honest subject, your physical address, a working unsubscribe, honor opt-outs fast).',
  'Calls: check the National Do Not Call Registry and state rules; never use autodialers or prerecorded messages without consent.',
  'Texts: do not text a business number without prior consent (TCPA).',
];

const MAX = 20;

/** Trades where a missed call is usually an urgent job that goes to the next shop on the list. */
const URGENT = /(hvac|heating|cooling|air condition|a\/c|furnace|plumb|drain|sewer|water heater|electric|roof|garage door|locksmith|water damage|restoration|pest|septic|towing|appliance repair)/i;
export const FIT_NOTE = 'Fit is a rough guess from the public listing (size, hours, trade), not a prediction. Call or look at the shop before you rely on it.';

/**
 * Ranks a shop for missed-call recovery from its listing alone. Small-to-mid shops in urgent trades, with a phone number
 * and limited hours, miss the most calls they can't afford to miss. Very large shops usually already have someone on the phones.
 */
export function fitScore(p: Prospect, category = ''): { fit: number; why: string[] } {
  const why: string[] = [];
  if (!p.phone) return { fit: 0, why: ['No phone number on the listing, so there are no calls to recover.'] };
  let s = 15;
  const r = p.reviews;
  if (r === undefined) why.push('Size unknown: the listing shows no review count.');
  else if (r < 10) (s += 10), why.push(`Very small or new (${r} reviews): fewer calls to recover.`);
  else if (r < 50) (s += 25), why.push(`Small shop (${r} reviews): likely the owner answers the phone between jobs.`);
  else if (r < 300) (s += 35), why.push(`Busy but small (${r} reviews): enough calls that some get missed.`);
  else if (r < 1000) (s += 20), why.push(`Larger shop (${r} reviews): may already have someone on the phones.`);
  else (s += 5), why.push(`Large company (${r} reviews): probably has a call center.`);
  const text = `${category} ${p.name}`;
  if (URGENT.test(text)) (s += 20), why.push('Urgent trade: a missed call is often a job that goes to the next shop.');
  const h = (p.hours ?? []).join(' ').toLowerCase();
  if (h) {
    if (/open 24 hours/.test(h)) why.push('Open 24 hours: likely already answers at night.');
    else {
      const weekendClosed = /(saturday|sunday): closed/.test(h);
      const earlyClose = /[1-5]:\d\d\s*(?:pm|p\.m\.)|1[2-7]:\d\d(?!\s*am)/.test(h);
      if (weekendClosed || earlyClose) (s += 15), why.push('Closed evenings or weekends, when calls still come in.');
    }
  }
  if (p.website) (s += 5), why.push('Has a website, so you can learn about them before you call.');
  return { fit: Math.max(0, Math.min(100, s)), why };
}

/** Adds a fit score to each shop and puts the best fits first. Shops with no phone go last. */
export function rankProspects(list: Prospect[], category = ''): Prospect[] {
  return list
    .map((p) => ({ ...p, ...fitScore(p, category) }))
    .sort((a, b) => (b.fit ?? 0) - (a.fit ?? 0) || (b.reviews ?? 0) - (a.reviews ?? 0));
}
const clean = (s: unknown, n: number) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : undefined) || undefined;
const safeUrl = (s: unknown) => {
  const u = clean(s, 300);
  return u && /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : undefined;
};

/** Test and demo source. Every entry says it is an example, so it can never be mistaken for a real business. */
export const mockSource: ProspectSource = {
  id: 'mock',
  search: async (q) => ({
    source: 'mock',
    terms: 'Example data for testing. These are not real businesses.',
    prospects: [1, 2, 3].map((i) => ({ name: `Example ${q.category} ${i} (not real)`, website: `https://example.com/${i}`, address: `${q.place} (example)` })),
  }),
};

/** Google Places API (New), Text Search. Asks only for the fields shown, which also keeps the cost per search down. */
export function googlePlacesSource(key: string): ProspectSource {
  return {
    id: 'google_places',
    search: async (q, doFetch) => {
      try {
        const r = await doFetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-goog-api-key': key,
            // Rating, review count and hours put each search in Google's higher-priced tier, and are what the fit score needs.
            'x-goog-fieldmask': 'places.id,places.displayName,places.websiteUri,places.nationalPhoneNumber,places.formattedAddress,places.businessStatus,places.rating,places.userRatingCount,places.regularOpeningHours.weekdayDescriptions',
          },
          body: JSON.stringify({ textQuery: `${q.category} in ${q.place}`, pageSize: MAX }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!r.ok) return 'error';
        const j = await r.json();
        const places = Array.isArray(j?.places) ? j.places : [];
        return {
          source: 'google_places',
          terms: 'From Google Maps. Shown to you, not stored by Strat. Google Maps Platform terms limit saving this data; copy only what you will use, and check the terms before keeping a list.',
          prospects: rankProspects(
            places
              .slice(0, MAX)
              .filter((p: any) => !p?.businessStatus || p.businessStatus === 'OPERATIONAL')
              .map((p: any) => {
                const reviews = Number.isFinite(p?.userRatingCount) ? Math.max(0, Math.floor(p.userRatingCount)) : undefined;
                const rating = Number.isFinite(p?.rating) ? Math.round(p.rating * 10) / 10 : undefined;
                const hours = Array.isArray(p?.regularOpeningHours?.weekdayDescriptions) ? p.regularOpeningHours.weekdayDescriptions.slice(0, 7).map((d: unknown) => clean(d, 80)).filter(Boolean) : undefined;
                const out: Prospect = { name: clean(p?.displayName?.text, 120) as string, website: safeUrl(p?.websiteUri), phone: clean(p?.nationalPhoneNumber, 40), address: clean(p?.formattedAddress, 200) };
                const id = clean(p?.id, 200);
                if (id && /^[\w-]+$/.test(id)) out.placeId = id;
                if (reviews !== undefined) out.reviews = reviews;
                if (rating !== undefined) out.rating = rating;
                if (hours?.length) out.hours = hours;
                return out;
              })
              .filter((p: Prospect) => !!p.name),
            q.category,
          ),
        };
      } catch {
        return 'error';
      }
    },
  };
}

/** The configured source, or null. Only real sources count; the mock is for tests and is never picked here. */
export function prospectSource(env: ProspectEnv): ProspectSource | null {
  const k = (env.GOOGLE_PLACES_API_KEY || '').trim();
  return k ? googlePlacesSource(k) : null;
}

type Out = { status: number; body: Record<string, unknown> };

/** GET /api/prospects -> {enabled}. POST {category, place} -> results. Each search counts as one call of the daily allowance. */
export async function handleProspects(req: { method: string; token?: string; body: unknown; now?: number }, env: ProspectEnv, doFetch: Fetch, deps: { source?: ProspectSource | null; usage?: UsageStore } = {}): Promise<Out> {
  const source = deps.source !== undefined ? deps.source : prospectSource(env);
  if (req.method === 'GET') return { status: 200, body: { enabled: !!source } };
  if (req.method !== 'POST') return { status: 405, body: { error: 'method_not_allowed' } };
  if (!source) return { status: 503, body: { error: 'not_available' } };
  if (env.AGENT_PAUSED === '1') return { status: 503, body: { error: 'paused' } };
  // A paid source is never open to anonymous visitors.
  if (!authConfig(env)) return { status: 503, body: { error: 'sign_in_not_configured' } };
  const user = await verifyUser(env, req.token ?? '', doFetch);
  if (!user) return { status: 401, body: { error: 'sign_in_required' } };
  const b = req.body as { category?: unknown; place?: unknown; bizId?: unknown } | null;
  const category = clean(b?.category, 80);
  const place = clean(b?.place, 80);
  if (!category || !place) return { status: 400, body: { error: 'bad_request' } };

  const store = deps.usage ?? usageStore(env, doFetch);
  let plan = null;
  let paid = 0;
  if (store.kind === 'supabase') {
    const prof = await store.profile(user.id);
    if (!prof) return { status: 503, body: { error: 'limit_check_failed' } };
    if (prof.paused) return { status: 403, body: { error: 'user_paused' } };
    plan = prof.plan;
    paid = prof.paid ?? 0;
  }
  const res = await store.reserve(user.id, dailyCap(env, plan, paid), req.now ?? Date.now());
  if (res === 'denied') return { status: 429, body: { error: 'daily_limit' } };
  if (res === 'error') return { status: 503, body: { error: 'limit_check_failed' } };

  // Each search is a paid Google call, so it also counts against the monthly allowance per business owned.
  const svc = serviceConfig(env);
  if (svc && store.kind === 'supabase') {
    const owned = (await entitlement(env, doFetch, user.id)) ?? 0;
    const cap = owned * BUSINESS_CAPS.searchesPerMonth;
    const d = new Date(req.now ?? Date.now());
    const since = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
    const used = await svcRows<{ id: string }>(doFetch, svc, `usage_events?select=id&user_id=eq.${user.id}&kind=eq.search&created_at=gte.${encodeURIComponent(since)}&limit=${cap + 1}`);
    if (!used) return { status: 503, body: { error: 'limit_check_failed' } };
    if (used.length >= cap) return { status: 429, body: { error: 'monthly_limit' } };
    await svcPost(doFetch, svc, 'usage_events', { user_id: user.id, kind: 'search' });
  }

  const out = await source.search({ category, place }, doFetch);
  if (out === 'error') return { status: 502, body: { error: 'source_error' } };
  // Businesses another operator of the same business is already working are marked, so nobody emails them twice.
  const bizId = clean(b?.bizId, 80);
  if (svc && bizId && out.prospects.length) {
    const keys = out.prospects.map((p) => prospectKey({ website: p.website }));
    const since = new Date((req.now ?? Date.now()) - CLAIM_DAYS * 86_400_000).toISOString();
    const held = await svcRows<{ prospect_key: string }>(doFetch, svc, `prospect_claims?select=prospect_key&business_id=eq.${encodeURIComponent(bizId)}&user_id=neq.${user.id}&claimed_at=gte.${encodeURIComponent(since)}&prospect_key=in.(${keys.filter((k) => k.startsWith('w:')).map((k) => '"' + k.replace(/"/g, '') + '"').join(',') || '""'})`);
    const taken = new Set((held ?? []).map((r) => r.prospect_key));
    out.prospects = out.prospects.map((p, i) => (taken.has(keys[i]) ? { ...p, taken: true } : p));
  }
  return { status: 200, body: { ...out, fitNote: FIT_NOTE, reminders: COMPLIANCE } };
}
