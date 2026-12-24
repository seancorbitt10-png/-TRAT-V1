// Cold email from dedicated inboxes. Each business copy gets its own inbox (one is in the fee; more are paid by the
// user), bought by the site owner from a mailbox provider whose rules allow cold email, and added on the Admin page.
// This file imports and assigns inboxes, checks and sends each email, and reads replies and bounces.
// Off until OUTREACH_SENDING=1 and CONNECTIONS_KEY are set and an inbox is ready. Erasable TypeScript only.
import type { Fetch } from './provider.ts';
import { connectionsKey, seal, unseal } from './secretbox.ts';
import { dbFrom, type Db } from './db.ts';
import { optOut, sendingState, unsubUrl, type OutreachEnv } from './outreach.ts';
import { realTransport, type InMail, type Login, type Transport } from './mailbox.ts';
import { emailHash, EMAIL_RE, FOLLOW_DAYS, footer, honestSubject, looksLikeAddress, OL, type Sender } from '../src/lib/outreach.ts';
import { looksLikeSecret } from '../src/lib/secrets.ts';

const DAY = 86_400_000;
export type Out = { status: number; body: Record<string, unknown> };
export interface InboxRow {
  id: string; email: string; smtp_host: string; smtp_port: number; imap_host: string; imap_port: number; username: string;
  secret_ct: string; secret_iv: string; key_version: number; user_id: string | null; instance_id: string | null;
  status: 'ready' | 'paused' | 'failed'; ready_at: string; daily_limit: number; last_sent_at: string | null; last_check_at: string | null;
  last_uid: number; uid_validity: string; fails: number; note: string; created_at: string;
}

// ---------- importing the provider's list ----------
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  const t = text.replace(/^\ufeff/, '');
  const sep = (t.split('\n', 1)[0].match(/\t/g)?.length ?? 0) > 2 ? '\t' : (t.split('\n', 1)[0].match(/;/g)?.length ?? 0) > 3 ? ';' : ',';
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
const COLS: Record<string, string[]> = {
  email: ['email', 'emailaddress', 'mailbox', 'address', 'fromemail', 'emailaccount'],
  username: ['smtpusername', 'username', 'smtpuser', 'user', 'login', 'imapusername'],
  password: ['smtppassword', 'password', 'apppassword', 'pass', 'emailpassword', 'imappassword'],
  smtpHost: ['smtphost', 'smtpserver', 'smtp', 'outgoingserver'],
  smtpPort: ['smtpport'],
  imapHost: ['imaphost', 'imapserver', 'imap', 'incomingserver'],
  imapPort: ['imapport'],
};
const HOST = /^(?=.{4,200}$)[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/i;
export interface NewInbox { email: string; username: string; password: string; smtpHost: string; smtpPort: number; imapHost: string; imapPort: number }
/** Reads the CSV a mailbox provider exports. Column names differ, so the common ones are all understood. */
export function parseInboxes(text: string): { inboxes: NewInbox[]; problems: string[] } {
  const rows = parseCsv(text.slice(0, 1_000_000));
  if (rows.length < 2) return { inboxes: [], problems: ['The list needs a first line with column names and at least one inbox under it.'] };
  const names = rows[0].map((h) => h.toLowerCase().replace(/[^a-z]/g, ''));
  const at = Object.fromEntries(Object.entries(COLS).map(([k, opts]) => [k, opts.map((o) => names.indexOf(o)).find((i) => i >= 0) ?? -1])) as Record<string, number>;
  const need = ['email', 'password', 'smtpHost'].filter((k) => at[k] < 0);
  if (need.length) return { inboxes: [], problems: [`I could not find a column for ${need.map((k) => ({ email: 'the email address', password: 'the password', smtpHost: 'the SMTP host' })[k as 'email']).join(', ')}.`] };
  const problems: string[] = [];
  const inboxes: NewInbox[] = [];
  const cell = (r: string[], k: string) => (at[k] >= 0 ? (r[at[k]] ?? '').trim() : '');
  rows.slice(1, 1001).forEach((r, i) => {
    const email = cell(r, 'email').toLowerCase();
    const x: NewInbox = { email, username: cell(r, 'username') || email, password: cell(r, 'password'), smtpHost: cell(r, 'smtpHost').toLowerCase(), smtpPort: parseInt(cell(r, 'smtpPort'), 10) || 465, imapHost: cell(r, 'imapHost').toLowerCase(), imapPort: parseInt(cell(r, 'imapPort'), 10) || 993 };
    const bad = !EMAIL_RE.test(email) ? 'email address' : !x.password ? 'password' : !HOST.test(x.smtpHost) ? 'SMTP host' : ![465, 587, 2525].includes(x.smtpPort) ? 'SMTP port (it has to be 465, 587 or 2525)' : x.imapHost && !HOST.test(x.imapHost) ? 'IMAP host' : '';
    if (bad) problems.push(`Line ${i + 2}: check the ${bad}.`);
    else if (!inboxes.some((y) => y.email === email)) inboxes.push(x);
  });
  return { inboxes, problems: problems.slice(0, 10) };
}
export async function saveInboxes(db: Db, env: OutreachEnv, list: NewInbox[], readyAt: string, dailyLimit: number): Promise<number | 'no_key'> {
  const key = connectionsKey(env);
  if (!key) return 'no_key';
  let n = 0;
  const known = await db.get<{ email: string }>('cold_inboxes?select=email&limit=1000');
  if (!known) return 0;
  for (const x of list) {
    const s = await seal(x.password, key, 'inbox:' + x.email);
    const row = { smtp_host: x.smtpHost, smtp_port: x.smtpPort, imap_host: x.imapHost, imap_port: x.imapPort, username: x.username, secret_ct: s.ct, secret_iv: s.iv, key_version: s.v, status: 'ready', fails: 0, note: '' };
    // An inbox added again keeps its owner, its warm-up date and its reading position; only its sign-in details change.
    if (known.some((k) => k.email === x.email) ? await db.patch(`cold_inboxes?email=eq.${encodeURIComponent(x.email)}`, row) : await db.post('cold_inboxes', { email: x.email, ...row, ready_at: readyAt, daily_limit: dailyLimit })) n++;
  }
  return n;
}
export async function loginFor(env: OutreachEnv, b: InboxRow): Promise<Login | null> {
  const key = connectionsKey(env);
  const password = key ? await unseal({ ct: b.secret_ct, iv: b.secret_iv, v: b.key_version }, key, 'inbox:' + b.email) : null;
  return password === null ? null : { email: b.email, smtpHost: b.smtp_host, smtpPort: b.smtp_port, imapHost: b.imap_host, imapPort: b.imap_port, username: b.username, password };
}

// ---------- when an inbox may send ----------
const OFFSET: Record<string, number> = { AK: 9, HI: 10, CA: 8, NV: 8, OR: 8, WA: 8, AZ: 7, CO: 7, ID: 7, MT: 7, NM: 7, UT: 7, WY: 7, AL: 6, AR: 6, IL: 6, IA: 6, KS: 6, LA: 6, MN: 6, MS: 6, MO: 6, NE: 6, ND: 6, OK: 6, SD: 6, TN: 6, TX: 6, WI: 6 };
/** Weekdays, 8 AM to 5 PM where the companies are (standard time). With only one run a day, any time that weekday. */
export function inWindow(state: string, now: number, oncePerDay: boolean): boolean {
  const d = new Date(now - (OFFSET[state] ?? 5) * 3_600_000);
  if (d.getUTCDay() === 0 || d.getUTCDay() === 6) return false;
  return oncePerDay || (d.getUTCHours() >= 8 && d.getUTCHours() < 17);
}
/** Minutes between two emails from one inbox when the run repeats through the day. */
export const GAP_MIN = 14;

export async function sentToday(db: Db, inboxId: string, now: number): Promise<number | null> {
  return db.count(`outreach_messages?select=id&inbox_id=eq.${inboxId}&status=neq.failed&created_at=gte.${encodeURIComponent(new Date(now - DAY).toISOString())}`);
}
/** A new inbox starts with 5 emails a day and gains 5 every two days until its limit: a sudden jump lands in spam. */
export function limitNow(b: { daily_limit: number; ready_at: string }, now: number): number {
  const days = (now - Date.parse(b.ready_at)) / DAY;
  return Number.isFinite(days) ? Math.min(b.daily_limit, 5 + 5 * Math.floor(Math.max(0, days) / 2)) : b.daily_limit;
}
/** The copy's inbox with the most room today, or why there is none. */
export async function pickInbox(db: Db, userId: string, instanceId: string, now: number): Promise<InboxRow | 'none' | 'warming' | 'full' | 'check_failed'> {
  const all = await db.get<InboxRow>(`cold_inboxes?select=*&user_id=eq.${userId}&instance_id=eq.${encodeURIComponent(instanceId)}&status=eq.ready&limit=20`);
  if (!all) return 'check_failed';
  if (!all.length) return 'none';
  const ready = all.filter((b) => Date.parse(b.ready_at) <= now);
  if (!ready.length) return 'warming';
  let best: InboxRow | null = null;
  let room = 0;
  for (const b of ready) {
    const n = await sentToday(db, b.id, now);
    if (n === null) return 'check_failed';
    const max = limitNow(b, now);
    if (max - n > room) (room = max - n), (best = b);
  }
  return best ?? 'full';
}

// ---------- one email, after every check ----------
export interface ColdSend { userId: string; instanceId: string; to: string; subject: string; body: string; step: number; sender: Sender; inbox: InboxRow; inReplyTo?: string }
export interface ColdDeps { db?: Db; transport?: Transport }
/** Keeps only the user's own booking, payment and sign-up links in a cold email. */
export function keepOnlyLinks(text: string, s: Sender): string {
  const mine = [s.booking, s.payment, s.signup].filter(Boolean);
  return text.replace(/\b(?:https?:\/\/|www\.)[^\s)>\]]+/gi, (u) => {
    const bare = u.replace(/[.,;:!?]+$/, '');
    return mine.some((m) => bare === m || bare === m.replace(/\/$/, '')) ? u : '[link removed]';
  });
}
const MSG_ID = /<([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})@/i;

/**
 * Sends one cold email: opt-outs, the inbox's daily limit, and the order and timing of follow-ups are all checked first.
 * step -1 is an answer to the company's own reply, which skips the order checks but nothing else.
 */
export async function sendOne(env: OutreachEnv, doFetch: Fetch, p: ColdSend, now: number, deps: ColdDeps = {}): Promise<Out & { messageId?: string }> {
  const st = sendingState(env);
  if (!st.on) return { status: 503, body: { error: 'sending_off', reason: st.reason } };
  const db = deps.db ?? dbFrom(env, doFetch)!;
  const to = p.to.trim().toLowerCase();
  if (!EMAIL_RE.test(to)) return { status: 400, body: { error: 'bad_email' } };
  if (!p.sender.name || !looksLikeAddress(p.sender.address)) return { status: 400, body: { error: 'sender_incomplete' } };
  const subject = honestSubject(p.subject);
  const words = p.body.replace(/\r\n?/g, '\n').trim().slice(0, OL.body);
  if (!subject || words.length < 10 || looksLikeSecret(words)) return { status: 400, body: { error: 'bad_request' } };
  if (p.inbox.status !== 'ready' || Date.parse(p.inbox.ready_at) > now) return { status: 429, body: { error: 'inbox_not_ready' } };
  const hash = await emailHash(to);
  // Unsubscribed anywhere means unsubscribed everywhere.
  const out = await db.get<{ email_hash: string }>(`outreach_optouts?select=email_hash&email_hash=eq.${hash}`);
  if (!out) return { status: 503, body: { error: 'check_failed' } };
  if (out.length) return { status: 409, body: { error: 'unsubscribed' } };
  const today = await sentToday(db, p.inbox.id, now);
  if (today === null) return { status: 503, body: { error: 'check_failed' } };
  if (today >= (p.step < 0 ? p.inbox.daily_limit : limitNow(p.inbox, now))) return { status: 429, body: { error: 'daily_limit' } };
  // Emails go in order and follow-ups wait their days, whatever the caller says.
  if (p.step >= 0) {
    const prior = await db.get<{ step: number; created_at: string }>(`outreach_messages?select=step,created_at,status&user_id=eq.${p.userId}&email_hash=eq.${hash}&status=neq.failed&created_at=gte.${encodeURIComponent(new Date(now - 60 * DAY).toISOString())}`);
    if (!prior) return { status: 503, body: { error: 'check_failed' } };
    if (prior.some((r) => r.step === p.step)) return { status: 409, body: { error: 'already_sent' } };
    if (p.step > 0) {
      const first = prior.find((r) => r.step === 0);
      const prev = prior.find((r) => r.step === p.step - 1);
      if (!first || !prev) return { status: 409, body: { error: 'out_of_order' } };
      const dueAt = Math.max(Date.parse(first.created_at) + FOLLOW_DAYS[p.step] * DAY, Date.parse(prev.created_at) + DAY);
      if (now < dueAt) return { status: 409, body: { error: 'not_due', dueAt: new Date(dueAt).toISOString() } };
    }
  }
  const login = await loginFor(env, p.inbox);
  if (!login) return { status: 503, body: { error: 'inbox_locked' } };
  const id = crypto.randomUUID();
  // The record goes in first; a unique rule in the database means the same email can never go out twice.
  if (!(await db.post('outreach_messages', { id, user_id: p.userId, email_hash: hash, step: p.step < 0 ? 3 : p.step, status: 'sending', inbox_id: p.inbox.id, instance_id: p.instanceId }))) return { status: 503, body: { error: 'save_failed' } };
  const messageId = `<${id}@${p.inbox.email.split('@')[1]}>`;
  const link = unsubUrl(env, id);
  const r = await (deps.transport ?? realTransport).send(login, {
    fromName: p.sender.name.replace(/["<>\\\r\n]/g, '').slice(0, 60), to, subject: p.step > 0 || p.step === -1 ? 'Re: ' + subject : subject,
    text: keepOnlyLinks(words, p.sender) + '\n\n' + footer(p.sender, link), messageId, inReplyTo: p.inReplyTo || undefined, unsub: link,
  });
  await db.patch(`outreach_messages?id=eq.${id}`, { status: r === 'sent' ? 'sent' : 'failed', provider_id: r === 'sent' ? messageId.slice(0, 80) : r });
  if (r === 'sent') {
    p.inbox.last_sent_at = new Date(now).toISOString();
    await db.patch(`cold_inboxes?id=eq.${p.inbox.id}`, { last_sent_at: p.inbox.last_sent_at, fails: 0 });
    return { status: 200, body: { ok: true, sentAt: p.inbox.last_sent_at }, messageId };
  }
  if (r === 'rejected') return { status: 422, body: { error: 'bad_address' } };
  // Three failures in a row, or a refused sign-in, takes the inbox out until the site owner looks at it.
  const fails = (Number(p.inbox.fails) || 0) + 1;
  p.inbox.fails = fails;
  const dead = r === 'login_failed' || fails >= 3;
  if (dead) p.inbox.status = 'failed';
  await db.patch(`cold_inboxes?id=eq.${p.inbox.id}`, { fails, ...(dead ? { status: 'failed', note: r === 'login_failed' ? 'The mail server refused the username or password.' : 'Three emails in a row could not be sent.' } : {}) });
  return { status: 502, body: { error: 'send_failed' } };
}

// ---------- replies and bounces ----------
export type OnReply = (r: { userId: string; instanceId: string; hash: string; from: string; subject: string; text: string; messageId: string; auto: boolean; inbox: InboxRow }) => Promise<void>;
/** Reads new mail in the inboxes that have waited longest. Only mail that answers one of our own emails is kept. */
export async function readInboxes(env: OutreachEnv, db: Db, now: number, timeLeft: () => boolean, onReply: OnReply, transport: Transport = realTransport, max = 12): Promise<{ checked: number; replies: number; bounces: number }> {
  const seen = { checked: 0, replies: 0, bounces: 0 };
  const boxes = await db.get<InboxRow>(`cold_inboxes?select=*&status=neq.paused&last_sent_at=not.is.null&order=last_check_at.asc.nullsfirst&limit=${max}`);
  for (const box of boxes ?? []) {
    if (!timeLeft()) break;
    const login = box.imap_host ? await loginFor(env, box) : null;
    const got = login ? await transport.read(login, { uid: Number(box.last_uid) || 0, validity: box.uid_validity }) : null;
    seen.checked++;
    for (const m of got?.mails ?? []) {
      if (m.from === box.email) continue;
      if (m.bounce) { if (await bounced(db, box, m, now)) seen.bounces++; continue; }
      const who = await matchReply(db, box, m);
      if (!who) continue;
      seen.replies++;
      await onReply({ ...who, from: m.from, subject: m.subject, text: m.text, messageId: m.messageId, auto: m.auto, inbox: box });
    }
    await db.patch(`cold_inboxes?id=eq.${box.id}`, { last_check_at: new Date(now).toISOString(), ...(got ? { last_uid: got.uid, uid_validity: got.validity } : {}) });
  }
  return seen;
}
type Match = { userId: string; instanceId: string; hash: string };
/** By the email it answers first (people often reply from another address), then by the address we wrote to. */
async function matchReply(db: Db, box: InboxRow, m: InMail): Promise<Match | null> {
  for (const ref of m.refs) {
    const id = MSG_ID.exec(ref)?.[1];
    if (!id) continue;
    const r = (await db.get<{ user_id: string; instance_id: string; email_hash: string }>(`outreach_messages?select=user_id,instance_id,email_hash&id=eq.${id.toLowerCase()}&inbox_id=eq.${box.id}`))?.[0];
    if (r) return { userId: r.user_id, instanceId: r.instance_id, hash: r.email_hash };
  }
  if (!EMAIL_RE.test(m.from)) return null;
  const hash = await emailHash(m.from);
  const r = (await db.get<{ user_id: string; instance_id: string }>(`outreach_messages?select=user_id,instance_id&email_hash=eq.${hash}&inbox_id=eq.${box.id}&order=created_at.desc&limit=1`))?.[0];
  return r ? { userId: r.user_id, instanceId: r.instance_id, hash } : null;
}
async function bounced(db: Db, box: InboxRow, m: InMail, now: number): Promise<boolean> {
  const id = MSG_ID.exec(m.refs.join(' ') + ' ' + m.text)?.[1]?.toLowerCase();
  const row = id ? (await db.get<{ email_hash: string; user_id: string }>(`outreach_messages?select=email_hash,user_id&id=eq.${id}&inbox_id=eq.${box.id}`))?.[0] : undefined;
  if (!row || /\b(delayed|will (?:keep|continue) (?:to )?try)/i.test(m.text.slice(0, 1500))) return false;
  await db.patch(`outreach_messages?id=eq.${id}`, { provider_id: 'bounced' });
  const q = await db.get<{ to_email: string }>(`outreach_queue?select=to_email&user_id=eq.${row.user_id}&email_hash=eq.${row.email_hash}&limit=1`);
  if (q?.[0]?.to_email) await db.patch(`prospect_pool?email=eq.${encodeURIComponent(q[0].to_email)}`, { bad: true });
  await db.patch(`outreach_queue?email_hash=eq.${row.email_hash}&status=eq.queued`, { status: 'stopped', stop_reason: 'bounced', next_at: null, to_email: '' });
  // Too many bad addresses in a week hurts the inbox, so it rests until the site owner looks at it.
  const week = encodeURIComponent(new Date(now - 7 * DAY).toISOString());
  const bad = await db.count(`outreach_messages?select=id&inbox_id=eq.${box.id}&provider_id=eq.bounced&created_at=gte.${week}`);
  const all = await db.count(`outreach_messages?select=id&inbox_id=eq.${box.id}&created_at=gte.${week}`);
  if (bad !== null && all !== null && bad >= 5 && bad / Math.max(all, 1) > 0.08) await db.patch(`cold_inboxes?id=eq.${box.id}`, { status: 'paused', note: `${bad} of the last ${all} emails bounced, so this inbox is resting.` });
  return true;
}
export { optOut };
