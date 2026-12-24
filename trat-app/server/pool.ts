// Finding companies in the open business list the site owner loaded (Overture Maps Foundation data, which may be kept
// and used, unlike Google Maps results). Shows only companies nobody else on $TRAT is working. Erasable TypeScript only.
import { clip, INSTANCE } from './ai.ts';
import { countSince, monthStart, recordUse } from './caps.ts';
import { copyOf, copyMissing, linksFor, senderOf } from './copies.ts';
import { emailFor, enqueue, type Ctx, type PoolRow } from './outbox.ts';
import { heldForLawyer } from './env.ts';
import { entitlement } from './billing.ts';
import type { Out } from './cold.ts';
import { CATS_FOR, NEW_PER_INBOX_PER_DAY, parsePlaces, renderCampaign, US_STATES, type Campaign } from '../src/lib/campaign.ts';
import { BUSINESS_CAPS } from '../src/lib/pricing.ts';

const PAGE = 20;
export async function handlePool(op: string, b: Record<string, unknown>, userId: string, c: Ctx): Promise<Out | null> {
  if (op !== 'find' && op !== 'queue-add') return null;
  const { db, env, doFetch, now } = c;
  const instanceId = String(b.instanceId || '');
  if (!INSTANCE.test(instanceId)) return { status: 400, body: { error: 'bad_request' } };
  const copy = await copyOf(db, userId, instanceId);
  if (copy === 'error') return { status: 503, body: { error: 'needs_database' } };
  if (!copy || copy.removed_at || !US_STATES[copy.state]) return { status: 409, body: { error: 'pick_state' } };

  if (op === 'find') {
    const owned = await entitlement(env, doFetch, userId);
    const used = await countSince(db, 'usage_events', `user_id=eq.${userId}&kind=eq.search`, monthStart(now));
    if (owned === null || used === null) return { status: 503, body: { error: 'limit_check_failed' } };
    if (used >= owned * BUSINESS_CAPS.searchesPerMonth) return { status: 429, body: { error: 'search_limit' } };
    const places = parsePlaces(typeof b.places === 'string' ? b.places : copy.places);
    const list = await db.rpc<PoolRow>('pick_prospects', { p_business: copy.business_id, p_cats: CATS_FOR[copy.business_id] ?? [], p_state: copy.state, p_places: places, p_limit: PAGE });
    if (!list) return { status: 503, body: { error: 'needs_database' } };
    await recordUse(db, userId, 'search');
    return { status: 200, body: { companies: list.map((p) => ({ id: p.id, name: p.name, city: p.city, state: p.state, zip: p.zip, phone: p.phone, website: p.website, hasEmail: !!p.email })) } };
  }

  // queue-add: the approved emails, sent on schedule to the companies the user picked.
  if (heldForLawyer(env, copy.business_id)) return { status: 409, body: { error: 'needs_lawyer' } };
  const links = await linksFor(db, env, copy);
  if (!links) return { status: 503, body: { error: 'check_failed' } };
  const missing = copyMissing(copy, links);
  if (missing.length) return { status: 409, body: { error: 'not_ready', missing } };
  const ids = (Array.isArray(b.ids) ? b.ids : []).map((x) => clip(x, 64)).filter((x) => /^[A-Za-z0-9-]{8,64}$/.test(x)).slice(0, NEW_PER_INBOX_PER_DAY);
  if (!ids.length) return { status: 400, body: { error: 'bad_request' } };
  const waiting = await db.count(`outreach_queue?select=id&user_id=eq.${userId}&instance_id=eq.${encodeURIComponent(instanceId)}&status=eq.queued&step=eq.0`);
  if (waiting === null) return { status: 503, body: { error: 'check_failed' } };
  if (waiting + ids.length > 100) return { status: 409, body: { error: 'queue_full' } };
  const rows = await db.get<PoolRow>(`prospect_pool?select=*&id=in.(${ids.join(',')})&state=eq.${copy.state}`);
  if (!rows) return { status: 503, body: { error: 'needs_database' } };
  const sender = senderOf(copy, links);
  const results: Record<string, string> = {};
  const found = await Promise.all(rows.map(async (p) => ({ p, email: await emailFor(c, p) })));
  for (const { p, email } of found) {
    if (!email) { results[p.id] = 'no_email'; continue; }
    const r = await enqueue(c, { userId, instanceId, bizId: copy.business_id, to: email, company: p.name, city: p.city, website: p.website || p.host, campaign: renderCampaign(copy.campaign as Campaign, { company: p.name, city: p.city }), sender, source: 'you' });
    results[p.id] = 'id' in r ? 'queued' : r.error;
  }
  return { status: 200, body: { ok: true, results } };
}
