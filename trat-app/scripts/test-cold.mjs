// Cold email from dedicated inboxes, business copy settings, client payments, enquiries, the prospect list and the
// Admin page, with a fake database, fake AI, fake mail server and fake Stripe. Run: node scripts/test-cold.mjs
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fakeDb } from './fakedb.mjs';
import { handleDesk, tick } from '../server/desk.ts';
import { inWindow, keepOnlyLinks, parseInboxes, readInboxes, saveInboxes, sendOne, limitNow } from '../server/cold.ts';
import { assignInboxes } from '../server/copies.ts';
import { takeReply } from '../server/outbox.ts';
import { emailsIn, findEmail, privateIp, robotsAllows } from '../server/findEmail.ts';
import { handleConnectWebhook } from '../server/connect.ts';
import { handleUnsub, sendingState } from '../server/outreach.ts';
import { handleShopRequest, resetLeadLimits } from '../server/leads.ts';
import { whoseTurn } from '../server/supply.ts';
import { schemaState, SCHEMA_VERSION } from '../server/db.ts';
import { checkCampaign, defaultCampaign, parsePlaces, renderCampaign } from '../src/lib/campaign.ts';
import { DESK_PROFILES } from '../src/lib/desk.ts';
import { emailHash } from '../src/lib/outreach.ts';

let n = 0;
const fails = [];
const ok = (c, m) => { n++; if (!c) fails.push(m); };
const NOW = Date.UTC(2026, 11, 23, 15, 0, 0); // a Wednesday, 10 AM in Georgia
const DAY = 86_400_000;
const A = '11111111-2222-4333-8444-555555555555';
const B = '99999999-2222-4333-8444-555555555555';
const KEY = Buffer.alloc(32, 7).toString('base64');
const env = { SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_ROLE_KEY: 'svc', SUPABASE_ANON_KEY: 'anon', OUTREACH_SENDING: '1', CONNECTIONS_KEY: KEY, OUTREACH_ALLOWED_EMAILS: 'sean@example.com', ADMIN_EMAILS: 'sean@example.com', PUBLIC_URL: 'https://hellostrat.com', DESK_SENDING: '1', RESEND_API_KEY: 're_test', DESK_DOMAIN: 'desk.example.com' };
const emails = { [A]: 'sean@example.com', [B]: 'other@example.com' };
const stripeCalls = [];
let stripe = () => ({});
let paidProfile = {};
const net = async (url, init) => {
  const token = String(init?.headers?.authorization || '').replace('Bearer ', '');
  if (url.endsWith('/auth/v1/user')) return { ok: !!emails[token], status: 200, json: async () => ({ id: token, email: emails[token], email_confirmed_at: 'x' }) };
  const adm = /admin\/users\/([^/]+)$/.exec(url);
  if (adm) return { ok: true, status: 200, json: async () => ({ email: emails[adm[1]], email_confirmed_at: 'x' }) };
  if (url.startsWith('https://api.stripe.com/v1/') || url.startsWith('https://api.stripe.com/v2/core/')) { const c = { path: url.includes('/v2/') ? 'v2/' + url.slice(31) : url.slice(26), method: init.method, body: decodeURIComponent(String(init.body ?? '')), head: init.headers }; stripeCalls.push(c); const j = stripe(c); return { ok: !j.error, status: j.error ? 400 : 200, json: async () => j }; }
  const pr = /profiles\?select=\*&user_id=eq\.([^&]+)/.exec(url) || /profiles\?select=plan[^&]*&user_id=eq\.([^&]+)/.exec(url);
  if (pr) return { ok: true, status: 200, json: async () => [paidProfile[pr[1]] ?? { plan: 'free' }] };
  return { ok: false, status: 500, json: async () => ({}) };
};
const outbox = [];
let sendResult = 'sent';
let inboxMail = [];
const transport = { send: async (box, m) => { if (sendResult === 'sent') outbox.push({ from: box.email, pass: box.password, ...m }); return sendResult; }, check: async () => 'ok', read: async (_b, since) => ({ mails: inboxMail.filter((m) => m.uid > since.uid), uid: Math.max(since.uid, ...inboxMail.map((m) => m.uid), 0), validity: '1' }) };
const service = [];
const mail = async (m) => { service.push(m); return true; };
let aiAnswer = JSON.stringify({ kind: 'interested', summary: 'Wants the price', answer: 'Thanks for writing back. The details and price are on the sign-up page.' });
const ai = async () => aiAnswer;
const db = fakeDb(NOW);
const deps = (now = NOW, d = db) => ({ db: d, ai, mail, now, cold: { transport }, find: async (s) => (s.includes('nomail') ? { email: '', why: 'none' } : { email: 'info@' + s.replace(/^https?:\/\//, '').replace(/\/.*$/, '') }) });
const post = (op, body, token = A, now = NOW, e = env, d = db) => handleDesk({ method: 'POST', op, token, body, query: new URLSearchParams() }, e, net, deps(now, d));
const get = (op, token = A, now = NOW, e = env, d = db) => handleDesk({ method: 'GET', op, token, body: null, query: new URLSearchParams() }, e, net, deps(now, d));
const sender = { name: 'Sean', company: 'Corbitt AI', address: '123 Main St, Woodstock, GA 30188' };

// ---- switches ----
ok(sendingState({}).reason === 'off' && sendingState({ OUTREACH_SENDING: '1' }).reason === 'no_provider' && sendingState({ OUTREACH_SENDING: '1', CONNECTIONS_KEY: KEY }).reason === 'no_database' && sendingState(env).on, 'cold email needs the switch, the key and the database');
for (const f of ['../server/cold.ts', '../server/outbox.ts']) ok(!/api\.resend\.com/.test(readFileSync(new URL(f, import.meta.url), 'utf8')), `${f}: cold email never goes through Resend`);

// ---- the sequence ----
for (const id of Object.keys(DESK_PROFILES)) for (const mode of ['ai', 'call']) {
  const links = { booking: 'https://hellostrat.com/#/book/sean', signup: 'https://hellostrat.com/#/start/abc' };
  const c = defaultCampaign(id, mode, links);
  const r = checkCampaign(c, [links.booking, links.signup]);
  ok(typeof r === 'object', `${id} ${mode}: the ready-made emails pass their own check: ${r}`);
  ok(c.emails[0].includes(mode === 'call' ? links.booking : links.signup) && !c.emails.join().includes(mode === 'call' ? links.signup : links.booking), `${id} ${mode}: the right next step`);
  ok(mode === 'call' || !/call/i.test(c.emails.join()), `${id}: fully AI never offers a call`);
}
const base = { subject: 'A note', emails: ['Hello there {company}, this is a long enough email.', 'Hello again {company}, this is a long enough email.', 'Last note {company}, this is a long enough email.'] };
ok(/link/.test(checkCampaign({ ...base, emails: [base.emails[0] + ' https://evil.example', ...base.emails.slice(1)] }, [])), 'a strange link is refused');
ok(/\[name\]/.test(checkCampaign({ ...base, emails: [base.emails[0] + ' [name]', ...base.emails.slice(1)] }, [])), 'a leftover blank is refused');
ok(/promise/.test(checkCampaign({ ...base, emails: [base.emails[0] + ' We guarantee more jobs.', ...base.emails.slice(1)] }, [])), 'a promise of results is refused');
ok(renderCampaign(base, { company: 'Roof {city} Co', city: '' }).emails[0].includes('Roof  city  Co') && renderCampaign(base, { company: '', city: '' }).emails[0].includes('your company'), 'company names cannot add placeholders; blanks read well');
ok(parsePlaces('Atlanta, marietta ;30188\n<script>').join('|') === 'atlanta|marietta|30188', 'places cleaned');
ok(keepOnlyLinks('See https://a.example/x and https://b.example', { booking: 'https://a.example/x', payment: '', signup: '' }) === 'See https://a.example/x and [link removed]', "only the user's own links stay");

// ---- inbox import ----
let imp = parseInboxes('Email,First Name,Password,SMTP Host,SMTP Port,IMAP Host,IMAP Port\nsean@getcorbitt.example,Sean,"p,w""1",smtp.mail.example,465,imap.mail.example,993\nbad,,x,smtp.mail.example,465,,\n');
ok(imp.inboxes.length === 1 && imp.inboxes[0].password === 'p,w"1' && imp.problems.length === 1, 'provider CSV read, quotes handled, bad lines named');
imp = parseInboxes('email,password,smtp_host,smtp_port,smtp_username\na@x.example,pw,smtp.mail.example,25,a\n');
ok(imp.inboxes.length === 0 && /465/.test(imp.problems[0]), 'port 25 refused: Vercel blocks it');
ok(/SMTP host/.test(parseInboxes('email,password\na@x.example,pw').problems[0]), 'a missing column is named');
let r = await handleDesk({ method: 'POST', op: 'admin-inboxes', token: B, body: { csv: 'x' }, query: new URLSearchParams() }, env, net, deps());
ok(r.status === 403, 'only the site owner reaches the Admin page');
const csv = 'email,password,smtp_host,smtp_port,imap_host,imap_port\n' + [1, 2, 3].map((i) => `s${i}@getcorbitt.example,secret-${i},smtp.mail.example,587,imap.mail.example,993`).join('\n');
r = await post('admin-inboxes', { csv, warmDays: 14 });
ok(r.status === 200 && r.body.saved === 3 && db.t.cold_inboxes.every((b) => !JSON.stringify(b).includes('secret-') && b.ready_at === new Date(NOW + 14 * DAY).toISOString()), 'inboxes saved with the password encrypted and a warm-up date');
{
  const b = { daily_limit: 30, ready_at: new Date(NOW).toISOString() };
  ok([0, 2, 5, 10, 40].map((d) => limitNow(b, NOW + d * DAY)).join() === '5,10,15,30,30', 'a new inbox works up from 5 a day to its limit');
}
ok((await saveInboxes(db, { ...env, CONNECTIONS_KEY: '' }, imp.inboxes, '', 30)) === 'no_key', 'no key, nothing stored');

// ---- a copy's settings ----
const inst = 'commercial-roofing';
r = await post('copy-save', { instanceId: inst, bizId: 'commercial-roofing', salesCall: false });
ok(r.status === 200 && db.t.desk_copies[0].sales_call === false && db.t.desk_copies[0].auto_reply === true, 'fully AI: the AI also answers replies');
r = await post('copy-switch', { instanceId: inst, autopilot: true });
ok(r.status === 409 && r.body.missing.map((m) => m.key).join() === 'area,price,sender,campaign', 'autopilot waits until everything is filled in, and says what is missing');
r = await post('copy-save', { instanceId: inst, state: 'ga', places: 'Woodstock, Atlanta', price: 249, sender });
ok(r.status === 200 && db.t.desk_copies[0].state === 'GA' && db.t.desk_copies[0].price_cents === 24900, 'state, places, price and sender saved');
ok((await post('copy-save', { instanceId: inst, price: 5 })).body.error === 'bad_price', 'a price under $20 is refused');
let v = (await get('desk')).body.copies[0];
ok(v.links.signup.startsWith('https://hellostrat.com/#/start/') && v.missing.map((m) => m.key).join() === 'campaign', 'only the emails are left to approve');
r = await post('campaign-approve', { instanceId: inst, campaign: v.suggested });
ok(r.status === 200, 'emails approved');
r = await post('copy-switch', { instanceId: inst, autopilot: true });
ok(r.status === 200 && db.t.desk_copies[0].autopilot === true, 'autopilot on');
await post('copy-save', { instanceId: inst, salesCall: true });
ok(db.t.desk_copies[0].campaign_at === null && db.t.desk_copies[0].autopilot === false, 'switching to calls means the emails must be read again');
await post('copy-save', { instanceId: inst, salesCall: false });
await post('campaign-approve', { instanceId: inst, campaign: v.suggested });
await post('copy-switch', { instanceId: inst, autopilot: true });
r = await post('copy-save', { instanceId: 'med-spa-replies', bizId: 'med-spa-replies', state: 'GA', price: 299, sender, salesCall: false });
await post('campaign-approve', { instanceId: 'med-spa-replies', campaign: v.suggested });
r = await post('copy-switch', { instanceId: 'med-spa-replies', autopilot: true });
ok(r.status === 409, 'med spa cannot email anyone before the lawyer review');

// ---- the scheduled run: assign, fill, send ----
const pool = [['p1', 'Acme Roofing', 'acme.example', ''], ['p2', 'Bolt Roofing', 'bolt.example', 'hello@bolt.example'], ['p3', 'No Mail Roofing', 'nomail.example', '']];
db.t.prospect_pool = pool.map(([id, name, host, email]) => ({ id: id + '00000000', cat: 'roofing', name, city: 'Woodstock', state: 'GA', zip: '30188', phone: '', website: 'https://' + host, host, email, commercial: 0, bad: false }));
db.fns.pick_prospects = async (a) => db.t.prospect_pool.filter((p) => !p.bad && p.state === a.p_state && a.p_cats.includes(p.cat) && !(db.t.prospect_claims ?? []).some((c) => c.prospect_key === 'w:' + p.host)).slice(0, a.p_limit);
r = await tick(env, net, deps());
ok(db.t.cold_inboxes.filter((b) => b.user_id === A).length === 1 && r.body.mailed === 0 && outbox.length === 0, 'the copy gets one inbox, and nothing goes out while it warms up');
ok(!(db.t.cold_inboxes.some((b) => b.instance_id === 'med-spa-replies')), 'no inbox for a business that is on hold');
const ready = NOW + 15 * DAY - 2 * DAY + DAY; // Wednesday, two weeks on
r = await tick(env, net, deps(ready));
ok(r.body.queued === 2 && r.body.mailed === 2, 'after warm-up: two companies found and emailed: ' + JSON.stringify(r.body));
ok(outbox[0].from === 's1@getcorbitt.example' && outbox[0].pass === 'secret-1' && outbox.some((m) => m.to === 'info@acme.example') && outbox.some((m) => m.to === 'hello@bolt.example'), "sent from the copy's own inbox, to the email on the listing or the company's site");
ok(outbox.every((m) => m.text.includes('123 Main St') && /To stop these emails: https:\/\/hellostrat\.com\/api\/leads\?op=unsub&id=/.test(m.text) && m.unsub && !/\{company\}|\{city\}/.test(m.subject + m.text) && !m.inReplyTo), 'every email has the address, an unsubscribe link and the details filled in');
ok(db.t.prospect_pool.find((p) => p.name === 'No Mail Roofing').bad === true, 'a company with no public email is not offered again');
const before = outbox.length;
r = await tick(env, net, deps(ready + 600_000));
ok(outbox.length === before && r.body.queued === 0, 'ten minutes later nothing repeats');
r = await tick(env, net, deps(ready + 3 * DAY)); // Saturday
ok(outbox.length === before, 'no email on a weekend');
r = await tick(env, net, deps(ready + 5 * DAY)); // Monday
ok(outbox.length === before + 2 && outbox.at(-1).subject.startsWith('Re: ') && outbox.at(-1).inReplyTo === outbox.find((m) => m.to === outbox.at(-1).to).messageId, 'follow-ups go out as real replies in the same conversation');
ok(inWindow('GA', NOW, false) && !inWindow('CA', NOW, false) && inWindow('CA', NOW, true) && !inWindow('GA', NOW - 5 * 3_600_000, false), 'sending keeps to working hours where the company is');

// ---- limits between copies ----
r = await post('copy-save', { instanceId: 'commercial-roofing-2', bizId: 'commercial-roofing', state: 'GA', price: 249, sender, salesCall: false });
const seq = { instanceId: 'commercial-roofing-2', to: 'owner@acme.example', website: 'https://acme.example', company: 'Acme', subject: 'Roof bids', emails: ['Hi, a short note about roof bids.', 'Hi again, a short follow-up note.', 'Last note from me about roof bids.'] };
r = await post('seq-approve', seq);
ok(r.status === 409 && r.body.error === 'taken', 'a second copy of the same business cannot email the same company');
await post('copy-save', { instanceId: 'commercial-cleaning', bizId: 'commercial-cleaning', state: 'GA', price: 199, sender, salesCall: false });
ok((await post('seq-approve', { ...seq, instanceId: 'commercial-cleaning' })).body.error === 'taken', 'nor can another business within 30 days');
db.t.prospect_claims.forEach((c) => (c.claimed_at = new Date(NOW - 31 * DAY).toISOString()));
ok((await post('seq-approve', { ...seq, instanceId: 'commercial-cleaning' })).status === 200, 'another business may after 30 days');
ok((await post('seq-approve', { ...seq, to: 'x@acme.example' })).body.error === 'taken', 'the same business waits 180 days');
ok((await post('seq-approve', { ...seq, instanceId: 'nope' })).body.error === 'set_up_first', 'a copy has to be set up first');

// ---- replies, bounces, unsubscribes ----
const first = outbox.find((m) => m.to === 'info@acme.example');
inboxMail = [{ uid: 5, from: 'pat@gmail.com', subject: 'Re: Following up', text: 'Sounds good, what does it cost?\n\nOn Wed, Dec 23, 2026 at 9:00 AM Sean <s1@x.example> wrote:\n> old', messageId: '<r1@gmail.com>', refs: [first.messageId], auto: false, bounce: false }, { uid: 6, from: 'news@shop.example', subject: 'Sale', text: 'Buy now', messageId: '<n1@shop.example>', refs: [], auto: false, bounce: false }];
const sentBefore = outbox.length;
service.length = 0;
r = await tick(env, net, deps(ready + 5 * DAY + 3_600_000));
ok(r.body.replies === 1 && db.t.outreach_replies.length === 1 && db.t.outreach_replies[0].company === 'Acme Roofing' && !/old/.test(db.t.outreach_replies[0].text), 'a reply from another address is matched by the conversation; other mail is ignored');
const back = outbox.slice(sentBefore).find((m) => m.to === 'pat@gmail.com');
ok(back?.inReplyTo === '<r1@gmail.com>' && db.t.outreach_replies[0].status === 'sent', 'fully AI: the answer goes out by itself, in the same conversation');
ok(db.t.outreach_queue.find((q) => q.company === 'Acme Roofing').status === 'stopped', 'and the follow-ups stop');
ok(service.some((m) => m.to === 'sean@example.com' && /wrote back/.test(m.subject)), 'the user hears about it');
r = await tick(env, net, deps(ready + 5 * DAY + 7_200_000));
ok(db.t.outreach_replies.length === 1, 'mail is read once');
await post('copy-switch', { instanceId: inst, autoReply: false });
const ctx = { env, doFetch: net, ...deps(ready + 6 * DAY) };
const box = db.t.cold_inboxes[0];
let t = await takeReply(ctx, { userId: A, instanceId: inst, hash: await emailHash('hello@bolt.example'), from: 'hello@bolt.example', subject: 'Re', text: 'Tell me more', messageId: '<r2@x>', auto: false, inbox: box });
ok(t.sent === false && db.t.outreach_replies.at(-1).status === 'new' && db.t.outreach_replies.at(-1).draft.length > 10, 'with that switched off, the answer waits for the user');
r = await post('reply-send', { id: db.t.outreach_replies.at(-1).id, body: 'Here is the page with the details.' }, A, ready + 6 * DAY);
ok(r.status === 200 && outbox.at(-1).to === 'hello@bolt.example', 'the user sends it');
t = await takeReply(ctx, { userId: A, instanceId: inst, hash: await emailHash('hello@bolt.example'), from: 'hello@bolt.example', subject: 'Re', text: 'unsubscribe', messageId: '<r3@x>', auto: false, inbox: box });
r = await sendOne(env, net, { userId: A, instanceId: inst, to: 'hello@bolt.example', subject: 'Hi', body: 'One more note for you.', step: -1, sender: { ...sender, booking: '', payment: '', signup: '', replyTo: '' }, inbox: box }, ready + 6 * DAY, { db, transport });
ok(t.kind === 'unsubscribe' && r.status === 409 && r.body.error === 'unsubscribed', 'unsubscribe by reply is final');
db.t.outreach_messages.push({ id: 'aaaaaaaa-1111-4111-8111-111111111111', user_id: A, email_hash: 'f'.repeat(64), inbox_id: box.id, status: 'sent', step: 0, created_at: new Date(ready).toISOString() });
db.t.outreach_queue.push({ id: 'q9', user_id: A, email_hash: 'f'.repeat(64), to_email: 'gone@dead.example', status: 'queued' });
inboxMail = [{ uid: 9, from: 'mailer-daemon@mail.example', subject: 'Undelivered', text: 'Message-ID: <aaaaaaaa-1111-4111-8111-111111111111@getcorbitt.example> 550 no such user', messageId: '<b@x>', refs: [], auto: true, bounce: true }];
box.last_uid = 6;
r = await readInboxes(env, db, ready + 6 * DAY, () => true, async () => { throw new Error('a bounce is not a reply'); }, transport);
ok(r.bounces === 1 && db.t.outreach_queue.find((q) => q.id === 'q9').status === 'stopped', 'a bounce ends the sequence and is not shown as a reply');
sendResult = 'login_failed';
r = await sendOne(env, net, { userId: A, instanceId: inst, to: 'new@co.example', subject: 'Hi', body: 'A note for you today.', step: 0, sender: { ...sender, booking: '', payment: '', signup: '', replyTo: '' }, inbox: { ...box } }, ready + 6 * DAY, { db, transport });
ok(r.status === 502 && db.t.cold_inboxes[0].status === 'failed' && /refused/.test(db.t.cold_inboxes[0].note), 'an inbox whose sign-in is refused is taken out');
sendResult = 'sent';
db.t.cold_inboxes.push({ ...db.t.cold_inboxes[1], id: 'spare', email: 's4@getcorbitt.example', user_id: null, instance_id: null });
await assignInboxes(db, env, net);
ok(db.t.cold_inboxes.filter((b) => b.user_id === A && b.instance_id === inst && b.status === 'ready').length === 1, 'and a working one takes its place');
const id = db.t.outreach_messages[0].id;
const page = await handleUnsub({ method: 'GET', id }, env, async () => { throw new Error('GET must not touch the database'); });
ok(page.status === 200 && page.html.includes('method="post"') && page.html.includes('op=unsub&amp;id=' + id), 'opening the unsubscribe link only shows a button');

// ---- removing a copy ----
db.t.desk_clients = [{ id: 'c1', user_id: A, instance_id: inst, status: 'live', facts: {} }];
ok((await post('copy-remove', { instanceId: inst })).body.error === 'has_clients', 'a business with live clients is not removed by accident');
db.t.desk_clients = [];
ok((await post('copy-remove', { instanceId: inst })).status === 200 && db.t.desk_copies[0].autopilot === false && !!db.t.desk_copies[0].removed_at, 'removing a copy stops its work');
await assignInboxes(db, env, net);
ok(!db.t.cold_inboxes.some((b) => b.instance_id === inst && b.status === 'ready'), 'and frees its inboxes');

// ---- paid copies, extra inboxes ----
{
  const d = fakeDb(NOW);
  const benv = { ...env, OUTREACH_ALLOWED_EMAILS: '', STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_x', STRIPE_PRICE_ROOFING: 'price_roof', STRIPE_PRICE_INBOX: 'price_box', STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_c' };
  paidProfile = { [A]: { plan: 'go', paid_businesses: 1, paid_by_business: { 'commercial-roofing': 1 }, paid_inboxes: 1, stripe_subscription: 'sub_1', stripe_customer: 'cus_1', billing_status: 'active' } };
  d.t.desk_copies = [1, 2].map((i) => ({ user_id: A, instance_id: 'r' + i, business_id: 'commercial-roofing', inboxes: 3, created_at: '2026-12-0' + i, state: 'GA', removed_at: null, sender, price_cents: 24900 }));
  d.t.cold_inboxes = [1, 2, 3, 4].map((i) => ({ id: 'b' + i, email: `b${i}@x.example`, status: 'ready', user_id: null, instance_id: null, ready_at: '2026-01-0' + i, created_at: '2026-01-01' }));
  const a = await assignInboxes(d, benv, net);
  ok(a.given === 2 && d.t.cold_inboxes.filter((b) => b.instance_id === 'r1').length === 2 && !d.t.cold_inboxes.some((b) => b.instance_id === 'r2'), 'inboxes follow what is paid: one in the fee, one extra, none for the unpaid copy');
  stripeCalls.length = 0;
  stripe = (c) => (c.method === 'GET' ? { id: 'sub_1', items: { data: [{ id: 'si_1', price: { id: 'price_roof' }, quantity: 1 }] } } : { id: 'si_2' });
  ok((await post('copy-inboxes', { instanceId: 'r1', inboxes: 4 }, A, NOW, benv, d)).body.error === 'agree_first', 'no charge without a yes to the price');
  d.t.desk_copies[1].inboxes = 1;
  d.t.desk_copies[0].inboxes = 1;
  r = await post('copy-inboxes', { instanceId: 'r1', inboxes: 3, agree: true }, A, NOW, benv, d);
  ok(r.status === 200 && /price=price_box&quantity=2/.test(stripeCalls.at(-1).body), 'two extra inboxes added to the same bill');

  // ---- client payments on Stripe Connect ----
  d.t.profiles = [{ user_id: A, connect_account: null, connect_ready: false }];
  stripe = (c) => (c.path === 'v2/accounts' ? { id: 'acct_123456' } : c.path === 'v2/account_links' ? { url: 'https://accounts.stripe.com/r/acct_123456#alu_x' } : c.path.startsWith('accounts/') ? { charges_enabled: true } : c.path === 'checkout/sessions' ? { url: 'https://checkout.stripe.com/c/1' } : {});
  r = await post('connect-start', {}, A, NOW, benv, d);
  const made = stripeCalls.find((c) => c.path === 'v2/accounts');
  ok(r.body.url.startsWith('https://accounts.stripe.com/') && /"fees_collector":"stripe"/.test(made.body) && /"losses_collector":"stripe"/.test(made.body) && !!made.head['stripe-version'], "the user's own Stripe account, with fees and disputes on it");
  ok((await get('connect', A, NOW, benv, d)).body.ready === true && d.t.profiles[0].connect_ready === true, 'ready once Stripe says so');
  d.t.desk_signups = [{ token: 'a'.repeat(24), user_id: A, business_id: 'commercial-roofing', instance_id: 'r1' }];
  const q = new URLSearchParams({ t: 'a'.repeat(24) });
  r = await handleDesk({ method: 'GET', op: 'intake', token: '', body: null, query: q }, benv, net, deps(NOW, d));
  ok(r.body.price === 249 && r.body.canPay === true && r.body.by.name === 'Sean', 'the sign-up page shows who, what and the price');
  const facts = { business: 'RoofCo', contact: 'Al', email: 'al@roofco.example', alertEmail: 'al@roofco.example', phone: '555-0100', area: 'GA', services: 'Roofs', hours: '9-5', booking: 'call us' };
  r = await handleDesk({ method: 'POST', op: 'intake', token: '', body: { t: 'a'.repeat(24), facts }, query: q }, benv, net, deps(NOW, d));
  const pay = stripeCalls.find((c) => c.path === 'checkout/sessions');
  ok(r.body.url === 'https://checkout.stripe.com/c/1' && pay.head['stripe-account'] === 'acct_123456' && /application_fee_percent\]=10/.test(pay.body) && /unit_amount\]=24900/.test(pay.body), "the client pays on the user's account with 10% to $TRAT");
  const cl = d.t.desk_clients[0];
  ok(cl.status === 'ready', 'not live before paying');
  ok((await post('client-save', { id: cl.id, bizId: 'commercial-roofing', instanceId: 'r1', facts, status: 'live' }, A, NOW, benv, d)).body.error === 'needs_payment', 'and cannot be put live around the payment');
  const hook = async (evt, acct = 'acct_123456') => {
    const payload = JSON.stringify({ created: NOW / 1000, account: acct, ...evt });
    const ts = NOW / 1000;
    return handleConnectWebhook({ payload, signature: `t=${ts},v1=${createHmac('sha256', 'whsec_c').update(`${ts}.${payload}`).digest('hex')}`, nowSec: ts }, benv, net, { db: d });
  };
  ok((await handleConnectWebhook({ payload: '{}', signature: 't=1,v1=00', nowSec: 1 }, benv, net, { db: d })).status === 400, 'unsigned notices change nothing');
  await hook({ type: 'checkout.session.completed', data: { object: { client_reference_id: cl.id, payment_status: 'paid', customer: 'cus_9', subscription: 'sub_9' } } }, 'acct_999999');
  ok(d.t.desk_clients[0].status === 'ready', "another account's notice cannot touch this client");
  await hook({ type: 'checkout.session.completed', data: { object: { client_reference_id: cl.id, payment_status: 'paid', customer: 'cus_9', subscription: 'sub_9' } } });
  ok(d.t.desk_clients[0].status === 'live' && d.t.desk_clients[0].pay_status === 'active', 'paid: live by itself');
  const inv = { type: 'invoice.paid', data: { object: { id: 'in_1', amount_paid: 24900, application_fee_amount: 2490, currency: 'usd', parent: { subscription_details: { subscription: 'sub_9', metadata: { client_id: cl.id } } } } } };
  await hook(inv); await hook(inv);
  ok(d.t.client_payments.length === 1 && d.t.client_payments[0].fee_cents === 2490, 'each payment counted once, with the share');
  r = await handleDesk({ method: 'POST', op: 'intake', token: '', body: { t: cl.intake_token, end: true }, query: q }, benv, net, deps(NOW, d));
  ok(r.status === 200 && /cancel_at_period_end=true/.test(stripeCalls.at(-1).body), 'the client can end it from their own link');
  await hook({ type: 'customer.subscription.deleted', data: { object: { id: 'sub_9', status: 'canceled', metadata: { client_id: cl.id } } } });
  ok(d.t.desk_clients[0].status === 'paused' && d.t.desk_clients[0].pay_status === 'cancelled', 'when the month runs out the client is paused, not deleted');

  // ---- enquiries ----
  const lenv = { ...benv, LEADS_ENGINE: '1', LEAD_PRICE_USD: '80' };
  paidProfile[B] = { plan: 'go', paid_businesses: 1, paid_by_business: { 'commercial-roofing': 1 }, stripe_subscription: 'sub_2', stripe_customer: 'cus_2', billing_status: 'active' };
  d.t.desk_copies[1] = { ...d.t.desk_copies[1], removed_at: '2026-12-20' };
  d.t.desk_copies.push({ user_id: B, instance_id: 'r1', business_id: 'commercial-roofing', state: 'GA', removed_at: null, sender, price_cents: 24900, created_at: '2026-12-05', buy_leads: true, leads_agreed_at: '2026-12-10', leads_max: 1 });
  const reqs = (id, ad) => ({ id, business_id: 'commercial-roofing', state: 'GA', business_name: 'Shop ' + id, contact_name: 'Kim Lee', email: `kim${id.slice(0, 1)}@shop.example`, phone: '', area: 'Woodstock', message: '', paid_ad: ad, assigned_to: null, status: 'new', created_at: new Date(NOW - 1000).toISOString() });
  const ids = ['1', '2', '3'].map((x) => `${x}aaaaaaa-1111-4111-8111-111111111111`);
  d.t.shop_requests = [reqs(ids[0], true), reqs(ids[1], true), reqs(ids[2], false)];
  stripe = (c) => (c.path === 'invoiceitems' ? { id: 'ii_1' } : {});
  stripeCalls.length = 0;
  await tick(benv, net, deps(NOW, d));
  ok(d.t.shop_requests.every((x) => !x.assigned_to), 'nothing is passed on while the lead engine is off');
  service.length = 0;
  await tick(lenv, net, deps(NOW, d));
  ok(d.t.shop_requests[0].assigned_to === B && d.t.shop_requests[1].assigned_to === null && stripeCalls.filter((c) => c.path === 'invoiceitems').length === 1 && /amount=8000/.test(stripeCalls[0].body), 'an ad enquiry goes to a user who agreed to buy, is billed once, and stops at their limit');
  ok(d.t.shop_requests[2].assigned_to === A, 'an enquiry that did not come from an ad goes to the next in turn, unbilled');
  ok(service.some((m) => m.to === 'kim1@shop.example' && /You get this because you asked/.test(m.text)), 'the owner hears from someone');
  ok((await whoseTurn(d, lenv, net, { ...reqs(ids[0], false), state: 'TX' }, NOW)) === null, 'nobody in that state: it waits');
  r = await post('lead-report', { id: ids[0], why: 'Not a real business' }, B, NOW, lenv, d);
  ok(r.status === 200, 'a user can report a bad enquiry');
  r = await post('admin-request', { id: ids[0], do: 'credit' }, A, NOW, lenv, d);
  ok(r.status === 200 && /amount=-8000/.test(stripeCalls.at(-1).body) && (await post('admin-request', { id: ids[0], do: 'credit' }, A, NOW, lenv, d)).status === 409, 'the site owner credits it, once');
  const adm = await get('admin', A, NOW, { ...lenv }, d);
  ok(adm.status === 200 && Array.isArray(adm.body.checks) && !/sk_test_x|whsec_|re_test|svc/.test(JSON.stringify(adm.body)), 'the Admin page says what works and never shows a key');
}

// ---- the public form ----
{
  resetLeadLimits();
  const bodies = [];
  const f = (old) => async (_u, i) => { bodies.push(JSON.parse(i.body)); return old && 'paid_ad' in bodies.at(-1) ? { ok: false, status: 400, json: async () => ({}) } : { ok: true, status: 201, json: async () => ({}) }; };
  const good = { business_name: 'X Roofing', contact_name: 'Al', email: 'al@x.example', consent: true, business_id: 'commercial-roofing', state: 'ga', source: 'Google Ads!', ad: true };
  await handleShopRequest({ method: 'POST', ip: '1', body: good }, env, f(false));
  ok(bodies[0].state === 'GA' && bodies[0].business_id === 'commercial-roofing' && bodies[0].source === 'googleads' && bodies[0].paid_ad === true, 'service, state and source saved');
  bodies.length = 0;
  const o = await handleShopRequest({ method: 'POST', ip: '2', body: good }, env, f(true));
  ok(o.status === 200 && !('state' in bodies[1]), 'before the database update the request is still saved');
}

// ---- finding an email on a company's own site ----
{
  const site = (pages) => async (u) => { const p = pages[new URL(u).pathname]; return p === undefined ? { status: 404, body: '' } : typeof p === 'object' ? { status: 301, location: p.to, body: '' } : { status: 200, type: 'text/html', body: p }; };
  ok((await findEmail('http://acme.example', site({ '/': '<a href="/contact-us">Contact</a>', '/contact-us': 'Write to <a href="mailto:Info@acme.example?subject=x">us</a> or bob@other.example' }))).email === 'info@acme.example', 'found on the contact page, own domain only');
  ok((await findEmail('acme.example', site({ '/': 'info@acme.example. No unsolicited emails please.' }))).why === 'asked_not_to', 'a site that says no unsolicited email is left alone');
  ok((await findEmail('acme.example', site({ '/robots.txt': 'User-agent: *\nDisallow: /', '/': 'info@acme.example' }))).why === 'asked_not_to', 'robots.txt is obeyed');
  ok(robotsAllows('User-agent: *\nDisallow: /admin\nAllow: /', '/contact') && !robotsAllows('User-agent: *\nDisallow: /contact', '/contact-us') && robotsAllows('User-agent: Bad\nDisallow: /', '/'), 'robots rules read correctly');
  ok(['127.0.0.1', '10.1.1.1', '169.254.169.254', '192.168.1.1', '::1', 'fd00::1', '::ffff:10.0.0.1', '100.64.0.1'].every(privateIp) && !privateIp('93.184.216.34'), 'private addresses are never opened');
  ok(emailsIn('noreply@acme.example logo@2x.png you@example.com owner@gmail.com', 'acme.example').join() === 'owner@gmail.com', 'junk addresses skipped');
}
// ---- the prospect list ----
db.fns.pool_counts = async () => [];
r = await post('admin-pool', { rows: [['id000001', 'roofing', 'Z Roof', 'Waco', 'tx', '76701', '', 'https://www.zroof.example/x', '', 1], ['id000002', 'nonsense', 'Q', 'Waco', 'TX', '', '', 'q.example', '', 0], ['id000003', 'roofing', 'No way to reach', 'Waco', 'TX', '', '', '', '', 0]] });
ok(r.status === 200 && r.body.saved === 1 && db.t.prospect_pool.at(-1).host === 'zroof.example', 'only usable listings are loaded');
await post('copy-save', { instanceId: 'commercial-roofing-3', bizId: 'commercial-roofing', state: 'TX', price: 249, sender, salesCall: false });
r = await post('find', { instanceId: 'commercial-roofing-3' });
ok(r.status === 200 && r.body.companies.length === 1 && !('email' in r.body.companies[0]), 'the finder shows companies');
r = await post('queue-add', { instanceId: 'commercial-roofing-3', ids: ['id000001'] });
ok(r.body.error === 'not_ready', 'and emails them only once the emails are approved');
// ---- database version ----
const sv = (status, body) => schemaState(env, async () => ({ ok: status < 300, status, json: async () => body }));
ok((await sv(200, [{ value: SCHEMA_VERSION }])) === 'ready' && (await sv(404, {})) === 'old' && (await sv(200, [])) === 'old' && (await sv(500, {})) === 'unreachable' && (await schemaState({}, net)) === 'off', 'the app knows when schema.sql has to be run');
{ const v = /\('schema', '(\d{4}-\d\d-\d\d)'\)/.exec(readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'))?.[1] ?? ''; ok(v >= SCHEMA_VERSION, 'schema.sql writes a version the code accepts'); }

if (fails.length) { console.error(fails.map((m) => '  x ' + m).join('\n')); console.error(`\n${fails.length} cold email problem(s)`); process.exit(1); }
console.log(`cold ok: ${n} checks`);
