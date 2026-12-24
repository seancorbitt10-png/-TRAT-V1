// Settings of each business copy a user runs: where it works, whether deals close by AI or with a call, its price, its
// approved emails and its switches. Also which copies are paid for, and which sending inboxes they get.
// Folded into /api/desk with ?op= because the Hobby plan allows 12 functions. Erasable TypeScript only.
import type { Fetch } from './provider.ts';
import type { Db } from './db.ts';
import { heldForLawyer, siteBase, type DeskEnv } from './env.ts';
import { entitlementByBusiness, inboxPrice, perBusiness, setExtraInboxes } from './billing.ts';
import { asData, clip, INSTANCE, type Ai } from './ai.ts';
import { deskAiLeft, recordUse } from './caps.ts';
import { allowListed, campaignPromptFor, sendingState } from './outreach.ts';
import { userEmail } from './mail.ts';
import type { InboxRow, Out } from './cold.ts';
import { checkCampaign, defaultCampaign, MAX_INBOXES, parsePlaces, US_STATES, type Campaign, type CloseMode } from '../src/lib/campaign.ts';
import { cleanSender, looksLikeAddress, parseDrafts, safeLink, type Sender } from '../src/lib/outreach.ts';
import { DESK_PROFILES, newToken } from '../src/lib/desk.ts';
import { looksLikeSecret } from '../src/lib/secrets.ts';

export interface CopyRow {
  user_id: string; instance_id: string; business_id: string; state: string; places: string; sales_call: boolean; price_cents: number | null;
  sender: Partial<Sender>; campaign: Partial<Campaign>; campaign_at: string | null; autopilot: boolean; auto_reply: boolean; inboxes: number;
  buy_leads: boolean; leads_max: number; leads_agreed_at: string | null; last_lead_at: string | null; last_fill_at: string | null; removed_at: string | null; created_at: string;
}
export const copyOf = async (db: Db, userId: string, instanceId: string): Promise<CopyRow | null | 'error'> => {
  const r = await db.get<CopyRow>(`desk_copies?select=*&user_id=eq.${userId}&instance_id=eq.${encodeURIComponent(instanceId)}`);
  return r === null ? 'error' : r[0] ?? null;
};
export const modeOf = (c: Pick<CopyRow, 'sales_call'>): CloseMode => (c.sales_call ? 'call' : 'ai');

/** The user's links as they stand now: the booking page for calls, the sign-up page where a client pays and starts. */
export async function linksFor(db: Db, env: DeskEnv, c: Pick<CopyRow, 'user_id' | 'instance_id' | 'business_id' | 'sender'>): Promise<{ booking: string; signup: string } | null> {
  const page = await db.get<{ slug: string; enabled: boolean }>(`booking_pages?select=slug,enabled&user_id=eq.${c.user_id}`);
  const have = await db.get<{ token: string }>(`desk_signups?select=token&user_id=eq.${c.user_id}&instance_id=eq.${encodeURIComponent(c.instance_id)}`);
  if (!page || !have) return null;
  let token = have[0]?.token ?? '';
  if (!token) {
    token = newToken();
    if (!(await db.post('desk_signups', { token, user_id: c.user_id, business_id: c.business_id, instance_id: c.instance_id }))) return null;
  }
  const own = safeLink(c.sender?.booking);
  return { booking: own || (page[0]?.enabled ? `${siteBase(env)}/#/book/${page[0].slug}` : ''), signup: `${siteBase(env)}/#/start/${token}` };
}
export const senderOf = (c: Pick<CopyRow, 'sender'>, links: { booking: string; signup: string }): Sender => ({ ...cleanSender(c.sender), ...links, payment: '' });

/** What still has to be done before this copy can email companies on its own, in plain words, in order. */
export function copyMissing(c: CopyRow, links: { booking: string; signup: string }): { key: string; label: string }[] {
  const s = cleanSender(c.sender);
  const out: { key: string; label: string }[] = [];
  if (!US_STATES[c.state]) out.push({ key: 'area', label: 'Pick the state this business works in' });
  if (!c.price_cents) out.push({ key: 'price', label: 'Set your monthly price' });
  if (!s.name || !looksLikeAddress(s.address)) out.push({ key: 'sender', label: 'Add your name and mailing address' });
  if (c.sales_call && !links.booking) out.push({ key: 'booking', label: 'Set your open times for calls' });
  if (!c.campaign_at) out.push({ key: 'campaign', label: 'Read and approve your three emails' });
  return out;
}

// ---------- which copies are paid for ----------
export interface Running { copy: CopyRow; entitled: boolean; inboxes: number }
/** Marks which of a user's copies are covered by what they pay for, oldest first, and how many inboxes each may have. */
export async function runningCopies(db: Db, env: DeskEnv, doFetch: Fetch, userId: string, copies?: CopyRow[]): Promise<Running[] | null> {
  const list = copies ?? (await db.get<CopyRow>(`desk_copies?select=*&user_id=eq.${userId}&removed_at=is.null&order=created_at.asc&limit=100`));
  const e = await entitlementByBusiness(env, doFetch, userId);
  if (!list || !e) return null;
  const left: Record<string, number> = { ...(e.byBiz ?? {}) };
  let preview = e.byBiz ? 0 : e.total;
  let extra = e.inboxes;
  return list.map((copy) => {
    const ok = !heldForLawyer(env, copy.business_id) && (e.byBiz ? (left[copy.business_id] ?? 0) > 0 : preview > 0);
    if (ok && e.byBiz) left[copy.business_id]--;
    else if (ok) preview--;
    const more = ok ? Math.min(extra, Math.max(0, copy.inboxes - 1)) : 0;
    extra -= more;
    return { copy, entitled: ok, inboxes: ok ? 1 + more : 0 };
  });
}
/** Cold email is for paid copies. Before billing is on, only the site owner's own listed accounts can send. */
export async function mayEmail(env: DeskEnv, doFetch: Fetch, userId: string): Promise<boolean> {
  if (perBusiness(env)) return true; // each copy is checked on its own by runningCopies
  if (!env.OUTREACH_ALLOWED_EMAILS) return false;
  const u = await userEmail(env, doFetch, userId);
  return !!u && allowListed(env, u);
}

/** Gives each paid copy the inboxes it should have and takes them back from copies that are gone or unpaid. */
export async function assignInboxes(db: Db, env: DeskEnv, doFetch: Fetch): Promise<{ given: number; freed: number; short: number } | null> {
  const copies = await db.get<CopyRow>('desk_copies?select=*&removed_at=is.null&order=created_at.asc&limit=1000');
  const boxes = await db.get<InboxRow>('cold_inboxes?select=id,email,user_id,instance_id,status,ready_at,created_at&order=ready_at.asc&limit=1000');
  if (!copies || !boxes) return null;
  const want = new Map<string, { userId: string; instanceId: string; n: number }>();
  for (const userId of new Set(copies.map((c) => c.user_id))) {
    if (!(await mayEmail(env, doFetch, userId))) continue;
    const run = await runningCopies(db, env, doFetch, userId, copies.filter((c) => c.user_id === userId));
    if (!run) return null; // could not check: change nothing
    for (const r of run) if (r.entitled) want.set(userId + '/' + r.copy.instance_id, { userId, instanceId: r.copy.instance_id, n: r.inboxes });
  }
  const res = { given: 0, freed: 0, short: 0 };
  for (const b of boxes) {
    if (!b.user_id) continue;
    const k = b.user_id + '/' + b.instance_id;
    const w = want.get(k);
    if (w && w.n > 0 && b.status !== 'failed') { w.n--; continue; }
    if (w && b.status === 'failed') continue; // keeps its owner on file; a working one is given on top
    await db.patch(`cold_inboxes?id=eq.${b.id}`, { user_id: null, instance_id: null });
    b.user_id = null;
    res.freed++;
  }
  const free = boxes.filter((b) => !b.user_id && b.status === 'ready');
  for (const w of want.values()) {
    for (; w.n > 0; w.n--) {
      const b = free.shift();
      if (!b) { res.short += w.n; break; }
      await db.patch(`cold_inboxes?id=eq.${b.id}&user_id=is.null`, { user_id: w.userId, instance_id: w.instanceId });
      res.given++;
    }
  }
  return res;
}

// ---------- what the app shows ----------
export async function copiesView(db: Db, env: DeskEnv, doFetch: Fetch, userId: string, now: number) {
  const run = await runningCopies(db, env, doFetch, userId);
  if (!run) return null;
  const boxes = (await db.get<InboxRow>(`cold_inboxes?select=email,instance_id,status,ready_at,daily_limit&user_id=eq.${userId}&limit=200`)) ?? [];
  const out = [];
  for (const r of run) {
    const c = r.copy;
    const links = await linksFor(db, env, c);
    if (!links) return null;
    const mine = boxes.filter((b) => b.instance_id === c.instance_id);
    out.push({
      instanceId: c.instance_id, bizId: c.business_id, state: c.state, places: c.places, salesCall: c.sales_call, price: c.price_cents ? c.price_cents / 100 : null,
      sender: cleanSender(c.sender), campaign: c.campaign_at ? c.campaign : null, campaignAt: c.campaign_at, suggested: defaultCampaign(c.business_id, modeOf(c), links),
      autopilot: c.autopilot, autoReply: c.auto_reply, inboxes: c.inboxes, buyLeads: c.buy_leads, leadsMax: c.leads_max, links, missing: copyMissing(c, links), entitled: r.entitled, held: heldForLawyer(env, c.business_id),
      boxes: mine.map((b) => ({ email: b.email, status: b.status === 'ready' && Date.parse(b.ready_at) > now ? 'warming' : b.status, readyAt: b.ready_at })),
    });
  }
  return out;
}

const sameLinks = (a: CopyRow, salesCall: boolean, booking: string) => a.sales_call === salesCall && safeLink(a.sender?.booking) === booking;

export async function handleCopies(op: string, b: Record<string, unknown>, u: { id: string }, env: DeskEnv, doFetch: Fetch, w: { db: Db; ai: Ai; now: number }): Promise<Out | null> {
  if (!['copy-save', 'campaign-draft', 'campaign-approve', 'copy-switch', 'copy-inboxes', 'copy-remove'].includes(op)) return null;
  const db = w.db;
  const instanceId = String(b.instanceId || '');
  if (!INSTANCE.test(instanceId)) return { status: 400, body: { error: 'bad_request' } };
  const at = `desk_copies?user_id=eq.${u.id}&instance_id=eq.${encodeURIComponent(instanceId)}`;
  const have = await copyOf(db, u.id, instanceId);
  if (have === 'error') return { status: 503, body: { error: 'needs_database' } };
  const stamp = { updated_at: new Date(w.now).toISOString() };
  const done = (ok: boolean, body: Record<string, unknown> = {}): Out => (ok ? { status: 200, body: { ok: true, ...body } } : { status: 503, body: { error: 'save_failed' } });

  if (op === 'copy-save') {
    const bizId = have?.business_id ?? String(b.bizId || '');
    if (!DESK_PROFILES[bizId]) return { status: 400, body: { error: 'bad_request' } };
    const patch: Record<string, unknown> = {};
    if (typeof b.state === 'string') patch.state = US_STATES[b.state.toUpperCase()] ? b.state.toUpperCase() : '';
    if (typeof b.places === 'string') patch.places = parsePlaces(b.places).join(', ').slice(0, 400);
    if (typeof b.salesCall === 'boolean') patch.sales_call = b.salesCall;
    if (b.price !== undefined) {
      const cents = Math.round(Number(b.price) * 100);
      if (!Number.isFinite(cents) || cents < 2000 || cents > 500_000) return { status: 400, body: { error: 'bad_price' } };
      patch.price_cents = cents;
    }
    if (b.sender && typeof b.sender === 'object') {
      const s = cleanSender({ ...(have?.sender ?? {}), ...(b.sender as object) });
      if (looksLikeSecret(JSON.stringify(s))) return { status: 400, body: { error: 'looks_like_secret' } };
      patch.sender = { name: s.name, company: s.company, address: s.address, booking: s.booking };
    }
    if (!have) return done(await db.post('desk_copies', { user_id: u.id, instance_id: instanceId, business_id: bizId, auto_reply: b.salesCall === false, ...patch }));
    // Changing how deals close, or the booking link, changes what the emails say, so they have to be approved again.
    const s = (patch.sender as Partial<Sender> | undefined) ?? have.sender;
    if (!sameLinks(have, (patch.sales_call as boolean | undefined) ?? have.sales_call, safeLink(s?.booking))) Object.assign(patch, { campaign_at: null, autopilot: false });
    return done(await db.patch(at, { ...patch, removed_at: null, ...stamp }));
  }
  if (!have) return { status: 404, body: { error: 'not_found' } };
  const links = await linksFor(db, env, have);
  if (!links) return { status: 503, body: { error: 'check_failed' } };

  if (op === 'campaign-draft') {
    const left = await deskAiLeft(db, env, doFetch, u.id, w.now);
    if (left === null) return { status: 503, body: { error: 'limit_check_failed' } };
    if (left <= 0) return { status: 429, body: { error: 'monthly_limit' } };
    await recordUse(db, u.id, 'desk_ai');
    const s = senderOf(have, links);
    const mode = modeOf(have);
    const link = mode === 'call' ? links.booking : links.signup;
    const ask = `<data>\nWriting as: ${asData(s.name || '[your name]')}${s.company ? ', ' + asData(s.company) : ''}\n${mode === 'call' ? 'Booking link: ' + (link || 'none') : 'Sign-up link: ' + link}\n</data>\n${clip(b.wish, 300) ? 'The user asked for: ' + asData(clip(b.wish, 300)) + '\n' : ''}Write the three emails now.`;
    const text = await w.ai(campaignPromptFor(have.business_id, mode), ask, 1000);
    const d = text ? parseDrafts(text, link) : null;
    const ok = d ? checkCampaign(d, [link]) : 'none';
    if (typeof ok === 'string') return { status: 502, body: { error: text === null ? 'ai_unavailable' : 'empty_reply' } };
    return { status: 200, body: { campaign: ok } };
  }
  if (op === 'campaign-approve') {
    const c = checkCampaign(b.campaign, [links.booking, links.signup]);
    if (typeof c === 'string') return { status: 400, body: { error: 'campaign', detail: c } };
    if (looksLikeSecret(c.emails.join('\n'))) return { status: 400, body: { error: 'looks_like_secret' } };
    return done(await db.patch(at, { campaign: c, campaign_at: new Date(w.now).toISOString(), ...stamp }));
  }
  if (op === 'copy-switch') {
    const patch: Record<string, unknown> = {};
    if (typeof b.autopilot === 'boolean') {
      if (b.autopilot && heldForLawyer(env, have.business_id)) return { status: 409, body: { error: 'needs_lawyer' } };
      const missing = b.autopilot ? copyMissing(have, links) : [];
      if (missing.length) return { status: 409, body: { error: 'not_ready', missing } };
      patch.autopilot = b.autopilot;
    }
    if (typeof b.autoReply === 'boolean') patch.auto_reply = b.autoReply;
    if (typeof b.buyLeads === 'boolean') {
      // Buying enquiries costs money, so it needs the person's own yes to the price each time it is switched on.
      if (b.buyLeads && b.agree !== true) return { status: 400, body: { error: 'agree_first' } };
      Object.assign(patch, { buy_leads: b.buyLeads, leads_agreed_at: b.buyLeads ? new Date(w.now).toISOString() : null });
    }
    if (b.leadsMax !== undefined) patch.leads_max = Math.max(0, Math.min(20, Math.floor(Number(b.leadsMax) || 0)));
    if (!Object.keys(patch).length) return { status: 400, body: { error: 'bad_request' } };
    return done(await db.patch(at, { ...patch, ...stamp }));
  }
  if (op === 'copy-inboxes') {
    const n = Math.floor(Number(b.inboxes));
    if (!(n >= 1 && n <= MAX_INBOXES)) return { status: 400, body: { error: 'bad_request' } };
    if (n > have.inboxes && b.agree !== true) return { status: 400, body: { error: 'agree_first' } };
    if (n > 1 && !inboxPrice(env)) return { status: 503, body: { error: 'inboxes_off' } };
    const all = await db.get<CopyRow>(`desk_copies?select=instance_id,inboxes&user_id=eq.${u.id}&removed_at=is.null&limit=100`);
    if (!all) return { status: 503, body: { error: 'check_failed' } };
    const extra = all.reduce((a, c) => a + Math.max(0, (c.instance_id === instanceId ? n : c.inboxes) - 1), 0);
    const r = await setExtraInboxes(env, doFetch, u.id, extra);
    if (r !== 'ok') return { status: r === 'payment_failed' ? 402 : 503, body: { error: r } };
    return done(await db.patch(at, { inboxes: n, ...stamp }));
  }
  // copy-remove: stops everything the server does for this copy. Clients who are live have to be ended first.
  const live = await db.get<{ id: string }>(`desk_clients?select=id&user_id=eq.${u.id}&instance_id=eq.${encodeURIComponent(instanceId)}&status=eq.live&limit=20`);
  if (!live) return { status: 503, body: { error: 'check_failed' } };
  if (live.length) return { status: 409, body: { error: 'has_clients', count: live.length } };
  await db.patch(`outreach_queue?user_id=eq.${u.id}&instance_id=eq.${encodeURIComponent(instanceId)}&status=eq.queued`, { status: 'stopped', stop_reason: 'removed', next_at: null, to_email: '' });
  if (have.inboxes > 1 && inboxPrice(env)) {
    const all = (await db.get<CopyRow>(`desk_copies?select=instance_id,inboxes&user_id=eq.${u.id}&removed_at=is.null&limit=100`)) ?? [];
    await setExtraInboxes(env, doFetch, u.id, all.filter((c) => c.instance_id !== instanceId).reduce((a, c) => a + Math.max(0, c.inboxes - 1), 0));
  }
  return done(await db.patch(at, { removed_at: new Date(w.now).toISOString(), autopilot: false, buy_leads: false, inboxes: 1, ...stamp }));
}
export { sendingState };
