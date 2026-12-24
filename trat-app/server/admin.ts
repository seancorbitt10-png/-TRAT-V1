// The site owner's Admin page: which keys work, the sending inboxes, the prospect list, and enquiries that wait for a
// user. Only sign-ins listed in ADMIN_EMAILS with a confirmed address get here. Shows whether a key works, never the
// key. Part of /api/desk because the Hobby plan allows 12 functions. Erasable TypeScript only.
import type { Fetch } from './provider.ts';
import { aiConfigured } from './provider.ts';
import { schemaState } from './db.ts';
import { siteBase, type DeskEnv } from './env.ts';
import { BIZ_PRICE_ENV, billingOn, bizPrice, inboxPrice, stripe } from './billing.ts';
import { connectionsKey } from './secretbox.ts';
import { limitNow, loginFor, parseInboxes, saveInboxes, type InboxRow, type Out } from './cold.ts';
import { assignInboxes } from './copies.ts';
import { realTransport } from './mailbox.ts';
import { connectOn } from './connect.ts';
import { deskDomain, deskSending } from './mail.ts';
import { sendingState } from './outreach.ts';
import { assign, creditLead, leadCents, leadsOn, whoseTurn, type ShopRow } from './supply.ts';
import { DAY, UUID } from './ai.ts';
import type { Ctx } from './outbox.ts';
import { BUSINESS_FEES, EXTRA_INBOX_FEE } from '../src/lib/pricing.ts';
import { POOL_CATS, US_STATES, WARMUP_DAYS } from '../src/lib/campaign.ts';
import { EMAIL_RE } from '../src/lib/outreach.ts';

export interface Check { id: string; group: string; label: string; ok: boolean; detail: string; vars: string[] }
const set = (env: DeskEnv, k: string) => !!String((env as Record<string, unknown>)[k] ?? '').trim();

/** Every setting, tested where it can be. Says which variable is missing in plain words; never returns a value. */
export async function checks(env: DeskEnv, doFetch: Fetch, lastTick: string | null, now: number): Promise<Check[]> {
  const out: Check[] = [];
  const add = (id: string, group: string, label: string, ok: boolean, detail: string, vars: string[]) => out.push({ id, group, label, ok, detail, vars: vars.filter((v) => !set(env, v)) });
  const db = await schemaState(env, doFetch);
  add('database', 'Basics', 'Database is up to date', db === 'ready', db === 'ready' ? 'schema.sql has been run.' : db === 'old' ? 'Run supabase/schema.sql again in Supabase, SQL Editor.' : 'The database did not answer. Check the service role key.', ['SUPABASE_SERVICE_ROLE_KEY']);
  add('ai', 'Basics', 'AI is connected', aiConfigured(env), aiConfigured(env) ? 'The key and model are set.' : 'Add the OpenAI key and model.', ['OPENAI_API_KEY', 'OPENAI_MODEL']);
  const age = lastTick ? now - Date.parse(lastTick) : Infinity;
  add('schedule', 'Basics', 'The scheduled run works', set(env, 'CRON_SECRET') && age < 26 * 3_600_000, !set(env, 'CRON_SECRET') ? 'Add a secret so the scheduled run can start.' : age === Infinity ? 'It has not run yet. It runs once a day at 9 AM Eastern.' : age < 26 * 3_600_000 ? (age < 2 * 3_600_000 ? 'It ran in the last two hours.' : 'It ran in the last day.') : 'It has not run for more than a day.', ['CRON_SECRET']);

  let mailOk = deskSending(env);
  let mailNote = mailOk ? 'Service email is on.' : 'Add the Resend key and domain, then set DESK_SENDING to 1.';
  if (env.RESEND_API_KEY && deskDomain(env)) {
    try {
      const r = await doFetch('https://api.resend.com/domains', { method: 'GET', headers: { authorization: 'Bearer ' + env.RESEND_API_KEY }, body: undefined as never });
      const list = r.ok ? (((await r.json()) as { data?: { name?: string; status?: string }[] }).data ?? []) : null;
      const d = list?.find((x) => x.name === deskDomain(env));
      if (list && d?.status !== 'verified') (mailOk = false), (mailNote = d ? 'Resend has not verified the domain yet. Check its DNS records.' : `Add ${deskDomain(env)} as a domain in Resend.`);
      else if (!list && r.status !== 401) mailNote += ' This key can only send, so I could not check the domain.';
      else if (!list) (mailOk = false), (mailNote = 'Resend refused the key.');
    } catch { mailNote += ' Resend did not answer just now.'; }
  }
  add('service-mail', 'Email', 'Service email (replies to leads, alerts)', mailOk, mailNote, ['RESEND_API_KEY', 'DESK_DOMAIN', 'DESK_SENDING']);
  add('inbound', 'Email', 'Receiving email', set(env, 'RESEND_WEBHOOK_SECRET') && !!deskDomain(env), set(env, 'RESEND_WEBHOOK_SECRET') ? 'The webhook secret is set.' : 'Turn on receiving in Resend and add its webhook secret.', ['RESEND_WEBHOOK_SECRET']);
  const st = sendingState(env);
  add('cold', 'Email', 'Email to new companies', st.on, st.on ? 'Switched on. It sends only from the inboxes below.' : st.reason === 'off' ? 'Set OUTREACH_SENDING to 1 when the inboxes are warmed up.' : 'The key that protects the inbox passwords is missing or not 32 bytes.', ['CONNECTIONS_KEY', 'OUTREACH_SENDING']);

  let payOk = billingOn(env);
  let payNote = payOk ? '' : 'Add the Stripe key, its webhook secret and a price for each business.';
  const wrong: string[] = [];
  if (env.STRIPE_SECRET_KEY) {
    const want = [...Object.keys(BIZ_PRICE_ENV).map((b) => [String(BIZ_PRICE_ENV[b]), bizPrice(env, b), BUSINESS_FEES[b]] as const), ['STRIPE_PRICE_INBOX', inboxPrice(env), EXTRA_INBOX_FEE] as const].filter((x) => x[1]);
    const got = await Promise.all(want.map(async ([name, id, usd]) => ({ name, usd, r: await stripe(env, doFetch, 'GET', 'prices/' + encodeURIComponent(id)) })));
    for (const g of got) if (!g.r.ok) wrong.push(`${g.name} was not found in Stripe`); else if (g.r.j.unit_amount !== Math.round(g.usd * 100) || g.r.j.recurring?.interval !== 'month' || g.r.j.currency !== 'usd') wrong.push(`${g.name} should be $${g.usd} a month`);
    if (wrong.length) (payOk = false), (payNote = wrong.join('. ') + '.');
    else if (payOk) payNote = `${want.length} prices match the app.${env.STRIPE_SECRET_KEY.startsWith('sk_test_') ? ' Stripe is in test mode, so no real money moves.' : ''}`;
  }
  add('billing', 'Money', 'Users pay for businesses', payOk, payNote, ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', ...Object.values(BIZ_PRICE_ENV).map(String).filter((x) => x !== 'STRIPE_PRICE_MED_SPA'), 'STRIPE_PRICE_INBOX']);
  add('connect', 'Money', "Clients pay users, and $TRAT's 10%", connectOn(env), connectOn(env) ? 'The second webhook secret is set.' : 'Turn on Connect in Stripe and add the second webhook secret.', ['STRIPE_CONNECT_WEBHOOK_SECRET']);
  add('leads', 'Growth', 'Passing on enquiries from shop owners', leadsOn(env), leadsOn(env) ? (leadCents(env) ? `On. An enquiry from an ad costs the user $${leadCents(env) / 100}.` : 'On for enquiries that did not come from an ad. Set a price to bill ad enquiries.') : 'Off. Enquiries are saved and wait below.', ['LEADS_ENGINE', 'LEAD_PRICE_USD']);
  return out;
}

const clean = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '');

export async function handleAdmin(op: string, method: string, b: Record<string, unknown>, u: { id: string; email?: string }, c: Ctx): Promise<Out> {
  const { db, env, doFetch, now } = c;
  if (op === 'admin' && method === 'GET') {
    const tick = (await db.get<{ value: string }>('trat_meta?select=value&key=eq.tick'))?.[0]?.value ?? null;
    const [list, inboxes, pool, requests, users, copies, clients] = await Promise.all([
      checks(env, doFetch, tick, now),
      db.get<InboxRow>('cold_inboxes?select=id,email,smtp_host,status,ready_at,daily_limit,user_id,instance_id,note,last_sent_at,last_check_at&order=created_at.asc&limit=1000'),
      db.rpc<{ state: string; cat: string; n: number }>('pool_counts', {}),
      db.get<ShopRow>('shop_requests?select=*&or=(assigned_to.is.null,and(reported_at.not.is.null,credited_at.is.null))&status=neq.closed&order=created_at.desc&limit=100'),
      db.count('profiles?select=user_id'), db.count('desk_copies?select=user_id&removed_at=is.null'), db.count('desk_clients?select=id&status=eq.live'),
    ]);
    return { status: 200, body: {
      checks: list, tick, warmupDays: WARMUP_DAYS, counts: { users, copies, clients },
      inboxes: (inboxes ?? []).map((x) => ({ id: x.id, email: x.email, host: x.smtp_host, status: x.status === 'ready' && Date.parse(x.ready_at) > now ? 'warming' : x.status, readyAt: x.ready_at, dailyLimit: limitNow(x, now), inUse: !!x.user_id, note: x.note, lastSent: x.last_sent_at })),
      pool: pool ?? [],
      requests: (requests ?? []).map((r) => ({ id: r.id, at: r.created_at, business: r.business_name, contact: r.contact_name, phone: r.phone, email: r.email, area: r.area, state: r.state, bizId: r.business_id, message: r.message, ad: r.paid_ad, assigned: !!r.assigned_to, report: r.reported_at ? (r as ShopRow & { report?: string }).report ?? '' : '', price: (r.price_cents ?? 0) / 100 })),
      databaseOld: !inboxes || !pool,
    } };
  }
  if (method !== 'POST') return { status: 405, body: { error: 'method_not_allowed' } };
  if (op === 'admin-inboxes') {
    const { inboxes, problems } = parseInboxes(typeof b.csv === 'string' ? b.csv : '');
    if (!inboxes.length) return { status: 400, body: { error: 'nothing_read', problems } };
    if (!connectionsKey(env)) return { status: 503, body: { error: 'no_key' } };
    const days = Math.max(0, Math.min(60, Math.floor(Number(b.warmDays ?? WARMUP_DAYS)) || 0));
    const limit = Math.max(5, Math.min(50, Math.floor(Number(b.dailyLimit)) || 30));
    const n = await saveInboxes(db, env, inboxes, new Date(now + days * DAY).toISOString(), limit);
    if (n === 'no_key' || n === 0) return { status: 503, body: { error: n === 0 ? 'needs_database' : 'no_key' } };
    await assignInboxes(db, env, doFetch);
    return { status: 200, body: { ok: true, saved: n, problems } };
  }
  if (op === 'admin-inbox') {
    const id = String(b.id || '');
    const box = UUID.test(id) ? (await db.get<InboxRow>(`cold_inboxes?select=*&id=eq.${id}`))?.[0] : undefined;
    if (!box) return { status: 404, body: { error: 'not_found' } };
    if (b.do === 'pause' || b.do === 'resume') return (await db.patch(`cold_inboxes?id=eq.${id}`, b.do === 'pause' ? { status: 'paused', note: 'Paused by you.' } : { status: 'ready', fails: 0, note: '' })) ? { status: 200, body: { ok: true } } : { status: 503, body: { error: 'save_failed' } };
    if (b.do === 'remove') return (await db.del(`cold_inboxes?id=eq.${id}`)) ? { status: 200, body: { ok: true } } : { status: 503, body: { error: 'save_failed' } };
    if (b.do !== 'check' && b.do !== 'test') return { status: 400, body: { error: 'bad_request' } };
    const login = await loginFor(env, box);
    if (!login) return { status: 503, body: { error: 'inbox_locked' } };
    const t = c.cold?.transport ?? realTransport;
    // A test email goes only to the signed-in site owner's own address.
    const r = b.do === 'check' ? await t.check(login) : !u.email || !EMAIL_RE.test(u.email) ? 'failed' : await t.send(login, { fromName: '$TRAT', to: u.email, subject: 'Test from your sending inbox', text: `This is a test from ${box.email}. If it is in your main inbox and not in spam, this inbox works.`, messageId: `<test-${crypto.randomUUID()}@${box.email.split('@')[1]}>` });
    const ok = r === 'ok' || r === 'sent';
    if (r === 'login_failed') await db.patch(`cold_inboxes?id=eq.${id}`, { status: 'failed', note: 'The mail server refused the username or password.' });
    return ok ? { status: 200, body: { ok: true } } : { status: 502, body: { error: r === 'login_failed' ? 'login_failed' : 'send_failed' } };
  }
  if (op === 'admin-pool') {
    const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 2000).map((x) => (Array.isArray(x) ? x : [])).map(([id, cat, name, city, state, zip, phone, website, email, commercial]) => {
      const host = (() => { try { return new URL(/^[a-z]+:/i.test(String(website)) ? String(website) : 'https://' + website).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } })();
      const e = clean(email, 200).toLowerCase();
      return { id: clean(id, 64), cat: clean(cat, 20), name: clean(name, 120), city: clean(city, 80), state: clean(state, 2).toUpperCase(), zip: clean(zip, 5), phone: clean(phone, 20), website: website ? clean(website, 200) : '', host: website ? host : '', email: EMAIL_RE.test(e) ? e : '', commercial: String(commercial) === '1' ? 1 : 0 };
    }).filter((r) => r.id && r.name && POOL_CATS.includes(r.cat as never) && US_STATES[r.state] && (r.host || r.email));
    if (!rows.length) return { status: 400, body: { error: 'nothing_read' } };
    return (await db.post('prospect_pool?on_conflict=id', rows, 'resolution=merge-duplicates,return=minimal')) ? { status: 200, body: { ok: true, saved: rows.length } } : { status: 503, body: { error: 'needs_database' } };
  }
  if (op === 'admin-request') {
    const id = String(b.id || '');
    const r = UUID.test(id) ? (await db.get<ShopRow>(`shop_requests?select=*&id=eq.${id}`))?.[0] : undefined;
    if (!r) return { status: 404, body: { error: 'not_found' } };
    if (b.do === 'close') return (await db.patch(`shop_requests?id=eq.${id}`, { status: 'closed' })) ? { status: 200, body: { ok: true } } : { status: 503, body: { error: 'save_failed' } };
    if (b.do === 'credit') return creditLead(db, env, doFetch, id, now);
    if (b.do === 'keep') return (await db.patch(`shop_requests?id=eq.${id}`, { reported_at: null })) ? { status: 200, body: { ok: true } } : { status: 503, body: { error: 'save_failed' } };
    if (b.do !== 'pass') return { status: 400, body: { error: 'bad_request' } };
    if (!r.business_id || !r.state) return { status: 409, body: { error: 'no_match' } };
    const to = await whoseTurn(db, env, doFetch, r, now);
    if (to === 'error') return { status: 503, body: { error: 'check_failed' } };
    if (!to) return { status: 409, body: { error: 'no_match' } };
    return (await assign(db, env, doFetch, c.mail, r, to, now)) ? { status: 200, body: { ok: true } } : { status: 409, body: { error: 'no_match' } };
  }
  return { status: 404, body: { error: 'unknown_op' } };
}
export const siteUrl = siteBase;
