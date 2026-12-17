// Prospect finding: search public business listings by category and place.
// A ProspectSource returns only what the source itself provides (name, public website, phone, address) plus the
// source's terms note. Nothing is invented. The Google Places source stays OFF until GOOGLE_PLACES_API_KEY is set,
// and makes no network call without it. Erasable TypeScript only.
import type { Fetch } from './provider.ts';
import { authConfig, verifyUser, type AuthEnv } from './auth.ts';
import { dailyCap, usageStore, type UsageEnv, type UsageStore } from './usage.ts';

export interface Prospect {
  name: string;
  website?: string;
  phone?: string;
  address?: string;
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
export interface ProspectEnv extends AuthEnv, UsageEnv {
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
          headers: { 'content-type': 'application/json', 'x-goog-api-key': key, 'x-goog-fieldmask': 'places.displayName,places.websiteUri,places.nationalPhoneNumber,places.formattedAddress' },
          body: JSON.stringify({ textQuery: `${q.category} in ${q.place}`, pageSize: MAX }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!r.ok) return 'error';
        const j = await r.json();
        const places = Array.isArray(j?.places) ? j.places : [];
        return {
          source: 'google_places',
          terms: 'From Google Maps. Shown to you, not stored by Strat. Google Maps Platform terms limit saving this data; copy only what you will use, and check the terms before keeping a list.',
          prospects: places
            .slice(0, MAX)
            .map((p: any) => ({ name: clean(p?.displayName?.text, 120), website: safeUrl(p?.websiteUri), phone: clean(p?.nationalPhoneNumber, 40), address: clean(p?.formattedAddress, 200) }))
            .filter((p: Prospect) => !!p.name),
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
  const b = req.body as { category?: unknown; place?: unknown } | null;
  const category = clean(b?.category, 80);
  const place = clean(b?.place, 80);
  if (!category || !place) return { status: 400, body: { error: 'bad_request' } };

  const store = deps.usage ?? usageStore(env, doFetch);
  let plan = null;
  if (store.kind === 'supabase') {
    const prof = await store.profile(user.id);
    if (!prof) return { status: 503, body: { error: 'limit_check_failed' } };
    if (prof.paused) return { status: 403, body: { error: 'user_paused' } };
    plan = prof.plan;
  }
  const res = await store.reserve(user.id, dailyCap(env, plan), req.now ?? Date.now());
  if (res === 'denied') return { status: 429, body: { error: 'daily_limit' } };
  if (res === 'error') return { status: 503, body: { error: 'limit_check_failed' } };

  const out = await source.search({ category, place }, doFetch);
  if (out === 'error') return { status: 502, body: { error: 'source_error' } };
  return { status: 200, body: { ...out, reminders: COMPLIANCE } };
}
