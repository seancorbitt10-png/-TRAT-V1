// Shop owners who ask for a service on a public page (from a search, a link or an ad). Each enquiry goes to one user
// who runs that business in that state, in fair turns, and an enquiry from an ad is billed to that user at cost.
// Off until LEADS_ENGINE=1; while off, enquiries are saved and wait on the Admin page. $TRAT runs no ads from here.
// Erasable TypeScript only.
import type { Fetch } from './provider.ts';
import type { Db } from './db.ts';
import { heldForLawyer, type DeskEnv } from './env.ts';
import { billLead, perBusiness } from './billing.ts';
import { linksFor, modeOf, runningCopies, senderOf, type CopyRow } from './copies.ts';
import { deskDomain, deskSending, displayName, notifyUser, replyAddress, type Mailer } from './mail.ts';
import { monthStart } from './caps.ts';
import { DAY, UUID } from './ai.ts';
import type { Out } from './cold.ts';
import { deskProfile } from '../src/lib/desk.ts';
import { EMAIL_RE, looksLikeAddress } from '../src/lib/outreach.ts';
import { emailHash } from '../src/lib/outreach.ts';

export interface ShopRow { id: string; created_at: string; business_name: string; contact_name: string; phone: string; email: string; area: string; message: string; business_id: string; state: string; website: string; paid_ad: boolean; assigned_to: string | null; instance_id: string; price_cents: number; billed_at: string | null; reported_at: string | null; credited_at: string | null }

/** Price of one enquiry from an ad, in cents, or 0 when it is not set. */
export const leadCents = (env: DeskEnv) => { const n = Math.round(Number(env.LEAD_PRICE_USD) * 100); return Number.isFinite(n) && n >= 100 && n <= 50_000 ? n : 0; };
export const leadsOn = (env: DeskEnv) => env.LEADS_ENGINE === '1';
/** Users can agree to buy ad enquiries only when there is a price and a way to bill it. */
export const paidLeadsOn = (env: DeskEnv) => leadsOn(env) && leadCents(env) > 0 && perBusiness(env);

/** The user whose turn it is: runs this business in this state, set up to answer, under their own monthly limit. */
export async function whoseTurn(db: Db, env: DeskEnv, doFetch: Fetch, r: ShopRow, now: number): Promise<CopyRow | null | 'error'> {
  if (heldForLawyer(env, r.business_id)) return null;
  const paid = r.paid_ad;
  const list = await db.get<CopyRow>(`desk_copies?select=*&business_id=eq.${r.business_id}&state=eq.${r.state}&removed_at=is.null${paid ? '&buy_leads=is.true&leads_agreed_at=not.is.null' : ''}&order=last_lead_at.asc.nullsfirst,created_at.asc&limit=200`);
  if (!list) return 'error';
  for (const c of list) {
    if (!c.price_cents || !c.sender?.name || !looksLikeAddress(c.sender?.address ?? '')) continue;
    if (paid) {
      const n = await db.count(`shop_requests?select=id&assigned_to=eq.${c.user_id}&instance_id=eq.${encodeURIComponent(c.instance_id)}&paid_ad=is.true&assigned_at=gte.${encodeURIComponent(monthStart(now))}`);
      if (n === null) return 'error';
      if (n >= c.leads_max) continue;
    }
    const run = await runningCopies(db, env, doFetch, c.user_id);
    if (run?.find((x) => x.copy.instance_id === c.instance_id)?.entitled) return c;
  }
  return null;
}

/** Hands one enquiry to one user, once. An ad enquiry is handed over only after Stripe accepted the charge. */
export async function assign(db: Db, env: DeskEnv, doFetch: Fetch, mail: Mailer, r: ShopRow, c: CopyRow, now: number): Promise<boolean> {
  const cents = r.paid_ad ? leadCents(env) : 0;
  const at = new Date(now).toISOString();
  // Only one run can take a request that nobody has.
  if (!(await db.take(`shop_requests?id=eq.${r.id}&assigned_to=is.null`, { assigned_to: c.user_id, instance_id: c.instance_id, assigned_at: at, status: 'assigned', price_cents: cents }))) return false;
  if (cents) {
    const ref = await billLead(env, doFetch, c.user_id, r.id, cents);
    if (!ref) {
      await db.patch(`shop_requests?id=eq.${r.id}`, { assigned_to: null, instance_id: '', assigned_at: null, status: 'new', price_cents: 0 });
      return false;
    }
    await db.patch(`shop_requests?id=eq.${r.id}`, { billed_at: at, bill_ref: ref });
  }
  const own = `desk_copies?user_id=eq.${c.user_id}&instance_id=eq.${encodeURIComponent(c.instance_id)}`;
  c.last_lead_at = at;
  await db.patch(own, { last_lead_at: at });
  const p = deskProfile(r.business_id);
  await intro(db, env, mail, r, c);
  await notifyUser(env, doFetch, mail, c.user_id, { subject: `New enquiry from ${r.business_name}`, text: `${r.contact_name} at ${r.business_name}${r.area ? ' in ' + r.area : ''} asked about help for a ${p?.client ?? 'business'}.${r.email ? '' : ' They left only a phone number, so give them a call.'}`, path: '/leads', idem: 'e-' + r.id });
  return true;
}
/** The owner asked to hear from someone, so they get one note with the next step, from the user, by service email. */
async function intro(db: Db, env: DeskEnv, mail: Mailer, r: ShopRow, c: CopyRow): Promise<void> {
  if (!deskSending(env) || !EMAIL_RE.test(r.email)) return;
  const out = await db.get<{ email_hash: string }>(`outreach_optouts?select=email_hash&email_hash=eq.${await emailHash(r.email)}`);
  if (!out || out.length) return;
  const links = await linksFor(db, env, c);
  const p = deskProfile(r.business_id);
  if (!links || !p) return;
  const s = senderOf(c, links);
  const next = modeOf(c) === 'call' ? (links.booking ? `The next step is a 15-minute call. Pick a time here: ${links.booking}` : 'The next step is a 15-minute call. What time suits you?') : `How it works, the price and the sign-up are here: ${links.signup}\nYou can also reply with any question.`;
  await mail({
    from: `${displayName(s.name)} <desk@${deskDomain(env)}>`, to: r.email, replyTo: replyAddress(env, c.user_id), subject: `Your enquiry about ${r.business_name}`,
    text: `Hi ${r.contact_name.split(' ')[0]},\n\nThanks for asking about the service on hellostrat.com. I look after it for ${p.client} businesses${r.area ? ' around ' + r.area : ''}.\n\n${next}\n\n--\n${[s.name, s.company].filter(Boolean).join(', ')}\n${s.address}\nYou get this because you asked for it on hellostrat.com. Reply with the word unsubscribe and I will not write again.`, idem: 'i-' + r.id,
  });
}
/** Passes on waiting enquiries, oldest first. Anything older than two weeks is left for the Admin page. */
export async function routeWaiting(db: Db, env: DeskEnv, doFetch: Fetch, mail: Mailer, now: number, timeLeft: () => boolean): Promise<number> {
  if (!leadsOn(env)) return 0;
  const list = await db.get<ShopRow>(`shop_requests?select=*&assigned_to=is.null&status=eq.new&business_id=neq.&state=neq.&created_at=gte.${encodeURIComponent(new Date(now - 14 * DAY).toISOString())}&order=created_at.asc&limit=50`);
  let n = 0;
  for (const r of list ?? []) {
    if (!timeLeft()) break;
    if (r.paid_ad && !paidLeadsOn(env)) continue;
    const c = await whoseTurn(db, env, doFetch, r, now);
    if (c && c !== 'error' && (await assign(db, env, doFetch, mail, r, c, now))) n++;
  }
  return n;
}
/** The user says an enquiry was not real. The site owner decides on the credit on the Admin page. */
export async function reportLead(db: Db, userId: string, b: Record<string, unknown>, now: number): Promise<Out> {
  const id = String(b.id || '');
  const why = typeof b.why === 'string' ? b.why.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 300) : '';
  if (!UUID.test(id) || why.length < 5) return { status: 400, body: { error: 'bad_request' } };
  const r = (await db.get<ShopRow & { assigned_at: string }>(`shop_requests?select=*&id=eq.${id}&assigned_to=eq.${userId}`))?.[0];
  if (!r) return { status: 404, body: { error: 'not_found' } };
  if (r.reported_at) return { status: 409, body: { error: 'already_reported' } };
  if (now - Date.parse(r.assigned_at) > 14 * DAY) return { status: 409, body: { error: 'too_late' } };
  return (await db.patch(`shop_requests?id=eq.${id}`, { report: why, reported_at: new Date(now).toISOString() })) ? { status: 200, body: { ok: true } } : { status: 503, body: { error: 'save_failed' } };
}
/** Gives the money for a reported enquiry back on the user's next bill. */
export async function creditLead(db: Db, env: DeskEnv, doFetch: Fetch, id: string, now: number): Promise<Out> {
  const r = UUID.test(id) ? (await db.get<ShopRow>(`shop_requests?select=*&id=eq.${id}`))?.[0] : undefined;
  if (!r?.assigned_to || !r.billed_at || !r.price_cents) return { status: 404, body: { error: 'not_found' } };
  if (r.credited_at) return { status: 409, body: { error: 'already_credited' } };
  const ref = await billLead(env, doFetch, r.assigned_to, r.id, r.price_cents, true);
  if (!ref) return { status: 502, body: { error: 'stripe_error' } };
  return (await db.patch(`shop_requests?id=eq.${id}`, { credited_at: new Date(now).toISOString() })) ? { status: 200, body: { ok: true } } : { status: 503, body: { error: 'save_failed' } };
}
