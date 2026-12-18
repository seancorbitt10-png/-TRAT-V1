// The operator pipeline: open shop list, prospecting, outreach email, booking and billing.
import { readFileSync } from 'node:fs';
import { fitScore, rankProspects, googlePlacesSource, FIT_NOTE } from '../server/prospects.ts';

let n = 0;
const ok = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } n++; };
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Shops opens straight away.
const shops = read('../src/pages/Shops.tsx');
const leads = read('../src/pages/Leads.tsx');
const home = read('../src/lib/useShopsHome.ts');
ok(!/Start missed-call recovery first/.test(shops + leads), 'no Start business step on Shops or Leads');
ok(!/Which copy|copies/.test(shops), 'no old "copy" wording on Shops');
ok(/useShopsHome\(\)/.test(shops) && /useShopsHome\(\)/.test(leads), 'Shops and Leads share one shop list');
ok(/start\(MCR_ID\)/.test(home), 'the shop list is set up on first visit');
ok(/sign-in is not set up on this site yet/.test(shops) && /Sign in to run the test/.test(shops), 'text-back test says when sign-in is missing');
ok(/in the shop setup above and save it/.test(shops), 'text-back test names the missing setup fields');
ok(/disabled=\{busy \|\| !msg\.trim\(\) \|\| !signInReady\}/.test(shops), 'text-back Send is off without sign-in');

// Prospecting: rank shops by how likely they are to miss calls, from the listing alone.
const mid = { name: 'Acme Heating & Air', phone: '(770) 555-0100', website: 'https://acme.example', reviews: 120, hours: ['Monday: 8:00 AM – 5:00 PM', 'Saturday: Closed', 'Sunday: Closed'] };
const f = fitScore(mid, 'HVAC');
ok(f.fit >= 80 && f.fit <= 100, 'busy small HVAC shop closed weekends scores high: ' + f.fit);
ok(f.why.length >= 3 && f.why.every((w) => typeof w === 'string' && w.length > 10), 'each score comes with plain reasons');
ok(fitScore({ name: 'No Phone Co' }, 'HVAC').fit === 0, 'no phone, no calls to recover');
const big = fitScore({ name: 'MegaCorp Plumbing', phone: '1', reviews: 4200, hours: ['Monday: Open 24 hours'] }, 'Plumbing');
ok(big.fit < f.fit && big.why.some((w) => /call center/.test(w)) && big.why.some((w) => /24 hours/.test(w)), 'large 24-hour company ranks lower');
ok(fitScore({ name: 'Tiny Landscaping', phone: '1', reviews: 3 }, 'Landscaping').fit < fitScore({ name: 'Tiny Plumbing', phone: '1', reviews: 3 }, 'Plumbing').fit, 'urgent trades rank higher');
ok(fitScore({ name: 'X', phone: '1' }, '').why.some((w) => /Size unknown/.test(w)), 'missing review count is said, not guessed');
const ranked = rankProspects([{ name: 'A', phone: '1', reviews: 5000 }, mid, { name: 'C' }], 'HVAC');
ok(ranked[0].name === mid.name && ranked[2].name === 'C', 'best fit first, no-phone last');
ok(/rough guess/.test(FIT_NOTE) && /not a prediction/.test(FIT_NOTE), 'fit is labelled as a guess');
{
  const calls = [];
  const src = googlePlacesSource('k');
  const res = await src.search({ category: 'HVAC', place: 'Woodstock, GA' }, async (url, init) => {
    calls.push({ url, init });
    return { ok: true, json: async () => ({ places: [
      { id: 'ChIJabc', displayName: { text: 'Open Shop' }, nationalPhoneNumber: '1', userRatingCount: 80, rating: 4.66, businessStatus: 'OPERATIONAL', regularOpeningHours: { weekdayDescriptions: ['Monday: 8:00 AM – 5:00 PM'] } },
      { id: 'ChIJdef', displayName: { text: 'Closed Shop' }, nationalPhoneNumber: '2', businessStatus: 'CLOSED_PERMANENTLY' },
      { id: 'bad id <x>', displayName: { text: 'Odd Id' }, nationalPhoneNumber: '3' },
    ] }) };
  });
  const mask = calls[0].init.headers['x-goog-fieldmask'];
  ok(/userRatingCount/.test(mask) && /regularOpeningHours/.test(mask) && /businessStatus/.test(mask) && /places\.id/.test(mask), 'asks Google for size, hours, status and id');
  ok(res.prospects.length === 2 && !res.prospects.some((p) => p.name === 'Closed Shop'), 'closed businesses dropped');
  const o = res.prospects.find((p) => p.name === 'Open Shop');
  ok(o.placeId === 'ChIJabc' && o.reviews === 80 && o.rating === 4.7 && o.hours.length === 1 && typeof o.fit === 'number', 'listing fields carried, rating rounded');
  ok(!res.prospects.find((p) => p.name === 'Odd Id').placeId, 'odd ids dropped');
}
const finder = read('../src/components/ShopFinder.tsx');
ok(/Google Places key/.test(finder) && /prospectsEnabled\(\)/.test(finder), 'finder shows an "add your key" state when off');
ok(/<ShopFinder/.test(read('../src/pages/Shops.tsx')), 'finder is on the Shops page');


// Cold email: AI drafts, the operator sends one at a time, unsubscribe and address required, off by default.
{
  const O = await import('../src/lib/outreach.ts');
  const S = await import('../server/outreach.ts');
  const A = await import('../server/agent.ts');
  const sender = O.cleanSender({ name: 'Sean', company: 'Strat Services', address: '123 Main St, Woodstock, GA 30188', replyTo: 'sean@example.com', booking: 'https://hellostrat.com/#/book/sean' });
  ok(O.senderMissing(sender).length === 0, 'complete sender passes');
  ok(O.senderMissing({ ...sender, address: 'Woodstock' }).includes('your mailing address'), 'a mailing address is required');
  ok(O.cleanSender({ booking: 'javascript:alert(1)', replyTo: 'nope' }).booking === '' && O.cleanSender({ replyTo: 'nope' }).replyTo === '', 'bad links and emails dropped');
  const f = O.footer(sender, 'https://hellostrat.com/api/leads?op=unsub&id=x');
  ok(f.includes('123 Main St') && f.includes('Strat Services') && /business offer/.test(f) && /To stop these emails: https/.test(f), 'footer has address, sender, offer label and unsubscribe link');
  ok(/reply with the word unsubscribe/.test(O.footer(sender)), 'copied emails unsubscribe by reply');
  ok(O.honestSubject('RE: Fwd: quick question') === 'quick question', 'subject cannot pretend to be a reply');
  const k = O.keepOnlyBooking('Book here https://hellostrat.com/#/book/sean or see https://evil.example/x.', sender.booking);
  ok(k.includes(sender.booking) && !k.includes('evil.example') && k.includes('[link removed]'), 'only the booking link survives');
  const good = JSON.stringify({ subject: 'Re: Missed calls at Acme', emails: ['Hi there, this is the first email about missed calls.', 'Hi again, a short follow-up on missed calls.', 'Hi, last note from me about missed calls.'] });
  const d = O.parseDrafts('Here you go: ' + good, sender.booking);
  ok(d && d.subject === 'Missed calls at Acme' && d.emails.length === 3, 'drafts parsed and subject cleaned');
  ok(O.parseDrafts('{"subject":"x","emails":["only one email here, long enough"]}') === null && O.parseDrafts('not json') === null, 'bad drafts refused');
  const DAY = 86400000, t0 = Date.parse('2026-12-01T12:00:00Z');
  const seq = { subject: 's', emails: ['a', 'b', 'c'], sent: ['', '', ''] };
  ok(O.nextStep(seq, t0).step === 0 && O.nextStep(seq, t0).due, 'first email is ready');
  const s1 = { ...seq, sent: [new Date(t0).toISOString(), '', ''] };
  ok(O.nextStep(s1, t0 + DAY).step === 1 && !O.nextStep(s1, t0 + DAY).due && O.nextStep(s1, t0 + 3 * DAY).due, 'follow-up waits 3 days');
  const s2 = { ...seq, sent: [new Date(t0).toISOString(), new Date(t0 + 6.5 * DAY).toISOString(), ''] };
  ok(!O.nextStep(s2, t0 + 7 * DAY).due && O.nextStep(s2, t0 + 7.5 * DAY).due, 'last note waits day 7 and a day after the follow-up');
  ok(O.nextStep({ ...s1, stop: 'replied' }, t0 + 9 * DAY) === null, 'a reply stops the sequence');
  ok((await O.emailHash(' A@B.com ')) === (await O.emailHash('a@b.com')), 'hash ignores case and spaces');

  // Drafting runs through the agent with sign-in and limits, and returns JSON drafts.
  ok(/Never claim you called the shop/.test(S.OUTREACH_PROMPT) && /Never invent statistics/.test(S.OUTREACH_PROMPT) && /Re: or Fwd:/.test(S.OUTREACH_PROMPT), 'draft prompt forbids made-up facts and fake replies');
  const parsed = A.parseAgentBody({ mode: 'outreach', message: 'go', prospect: { name: 'Acme HVAC', trade: 'HVAC', notes: ['Fit 80: small shop'] }, sender });
  ok(parsed.mode === 'outreach' && parsed.prospect.name === 'Acme HVAC' && parsed.sender.address === '', 'outreach body parsed, address never sent to the AI');
  ok(A.parseAgentBody({ mode: 'outreach', message: 'go', prospect: {} }) === 'bad_request', 'shop name required');
  ok(/<data>/.test(S.outreachContext(parsed.prospect, parsed.sender)), 'shop details go in as data');
  A.resetAgentLimits();
  const prov = async (url) => url.includes('/auth/v1/user') ? { ok: true, status: 200, json: async () => ({ id: 'u1' }) } : { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: good } }], usage: {} }) };
  const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon', OPENAI_API_KEY: 'k', OPENAI_MODEL: 'm' };
  const r = await A.handleAgent({ method: 'POST', ip: '1', token: 't', body: { mode: 'outreach', message: 'go', prospect: { name: 'Acme HVAC' }, sender } }, env, prov, { log: () => {}, usage: { kind: 'memory', reserve: async () => 'ok', record: async () => {}, profile: async () => null } });
  ok(r.status === 200 && r.body.emails.length === 3 && r.body.subject === 'Missed calls at Acme', 'agent returns three drafts');

  // Sending: off by default; on only with every key, for allowed confirmed accounts, in order, with an unsubscribe.
  ok(S.sendingState({}).reason === 'off' && S.sendingState({ OUTREACH_SENDING: '1' }).reason === 'no_provider', 'sending is off until turned on and connected');
  const body = { to: 'owner@acme.example', subject: 'Missed calls', body: 'Hi Pat, a short note about missed calls at Acme.', step: 0, sender };
  ok(S.parseSend({ ...body, sender: { ...sender, address: '' } }) === 'sender_incomplete', 'no address, no send');
  ok(S.parseSend({ ...body, to: 'not-an-email' }) === 'bad_email' && S.parseSend({ ...body, step: 5 }) === 'bad_request', 'bad recipient or step refused');
  ok(S.parseSend({ ...body, step: 1 }).subject === 'Re: Missed calls', 'follow-ups reply in the same thread');
  const off = await S.handleOutreach({ method: 'POST', op: 'outreach-send', token: 't', body }, {}, async () => { throw new Error('no calls'); });
  ok(off.status === 503 && off.body.error === 'sending_off', 'send refused while off, with no network call');
  const db = (opts = {}) => {
    const calls = [];
    const f = async (url, init) => {
      calls.push({ url, init });
      if (url.includes('/auth/v1/user')) return { ok: true, json: async () => ({ id: 'u1', email: opts.email ?? 'sean@example.com', email_confirmed_at: '2026-12-01' }) };
      if (url.includes('outreach_optouts?select')) return { ok: true, json: async () => opts.optout ? [{ email_hash: 'h' }] : [] };
      if (url.includes('outreach_messages?select=id')) return { ok: true, json: async () => Array.from({ length: opts.today ?? 0 }, (_, i) => ({ id: String(i) })) };
      if (url.includes('outreach_messages?select=step')) return { ok: true, json: async () => opts.prior ?? [] };
      if (url.includes('api.resend.com')) return { ok: true, json: async () => ({ id: 're_1' }) };
      return { ok: true, json: async () => ({}) };
    };
    f.calls = calls;
    return f;
  };
  const on = { OUTREACH_SENDING: '1', RESEND_API_KEY: 're_key', OUTREACH_FROM: 'Sean <sean@mail.example.com>', OUTREACH_ALLOWED_EMAILS: 'sean@example.com', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_ROLE_KEY: 's' };
  const now = Date.parse('2026-12-18T15:00:00Z');
  let f1 = db({ email: 'stranger@example.com' });
  ok((await S.handleOutreach({ method: 'POST', op: 'outreach-send', token: 't', body, now }, on, f1)).body.error === 'not_allowed' && !f1.calls.some((c) => c.url.includes('resend')), 'only allowed accounts can send');
  f1 = db({ optout: true });
  ok((await S.handleOutreach({ method: 'POST', op: 'outreach-send', token: 't', body, now }, on, f1)).body.error === 'unsubscribed', 'unsubscribed addresses are never emailed');
  f1 = db({ today: 40 });
  ok((await S.handleOutreach({ method: 'POST', op: 'outreach-send', token: 't', body, now }, on, f1)).body.error === 'daily_limit', 'daily limit enforced');
  f1 = db({ prior: [{ step: 0, created_at: new Date(now - 86400000).toISOString(), status: 'sent' }] });
  const nd = await S.handleOutreach({ method: 'POST', op: 'outreach-send', token: 't', body: { ...body, step: 1 }, now }, on, f1);
  ok(nd.body.error === 'not_due' && typeof nd.body.dueAt === 'string', 'follow-up refused before day 3');
  f1 = db();
  ok((await S.handleOutreach({ method: 'POST', op: 'outreach-send', token: 't', body: { ...body, step: 1 }, now }, on, f1)).body.error === 'out_of_order', 'no follow-up before the first email');
  f1 = db({ prior: [{ step: 0, created_at: new Date(now - 3600000).toISOString(), status: 'sent' }] });
  ok((await S.handleOutreach({ method: 'POST', op: 'outreach-send', token: 't', body, now }, on, f1)).body.error === 'already_sent', 'the same email never goes twice');
  f1 = db();
  const sent = await S.handleOutreach({ method: 'POST', op: 'outreach-send', token: 't', body, now }, on, f1);
  const rc = f1.calls.find((c) => c.url.includes('api.resend.com'));
  const rb = JSON.parse(rc.init.body);
  ok(sent.status === 200 && sent.body.ok, 'email sent when everything checks out');
  ok(/To stop these emails: https:\/\/hellostrat\.com\/api\/leads\?op=unsub&id=[0-9a-f-]{36}/.test(rb.text) && rb.text.includes('123 Main St'), 'sent email carries the unsubscribe link and address');
  ok(/^<https:\/\/hellostrat\.com\/api\/leads\?op=unsub&id=/.test(rb.headers['List-Unsubscribe']) && rb.headers['List-Unsubscribe-Post'] === 'List-Unsubscribe=One-Click', 'one-click unsubscribe headers');
  ok(rb.reply_to === 'sean@example.com' && rb.from === on.OUTREACH_FROM && rb.to[0] === 'owner@acme.example', 'from, reply-to and recipient set');
  const ins = f1.calls.find((c) => c.init?.method === 'POST' && c.url.endsWith('/rest/v1/outreach_messages'));
  ok(ins && !ins.init.body.includes('owner@acme.example') && /"email_hash":"[0-9a-f]{64}"/.test(ins.init.body), 'the address is stored only as a hash');

  // Unsubscribe link: opening shows a button, pressing (or one-click) records it, no sign-in.
  const id = '0b6f2f7e-1c1a-4d1e-9a7b-2b2f7e1c1a4d';
  const g = await S.handleUnsub({ method: 'GET', id }, on, async () => { throw new Error('GET must not touch the database'); });
  ok(g.status === 200 && /<form method="post"/.test(g.html), 'opening the link only shows a button (mail scanners open links)');
  f1 = async (url, init) => { f1.calls.push({ url, init }); return url.includes('select=email_hash') ? { ok: true, json: async () => [{ email_hash: 'a'.repeat(64) }] } : { ok: true, json: async () => ({}) }; };
  f1.calls = [];
  const p = await S.handleUnsub({ method: 'POST', id }, on, f1);
  ok(p.status === 200 && /unsubscribed/.test(p.html) && f1.calls.some((c) => c.url.includes('outreach_optouts') && c.init.method === 'POST'), 'pressing it records the unsubscribe');
  ok((await S.handleUnsub({ method: 'POST', id: 'nope' }, on, f1)).status === 400, 'bad ids refused');

  const api = read('../api/leads.ts');
  ok(/op === 'unsub'/.test(api) && /handleOutreach/.test(api), 'outreach and unsubscribe share the leads function');
  const schema = read('../supabase/schema.sql');
  ok(/create table if not exists public\.outreach_messages/.test(schema) && /create table if not exists public\.outreach_optouts/.test(schema), 'outreach tables in the schema');
  const ui = read('../src/components/Outreach.tsx');
  ok(/Mailing address/.test(ui) && /US email law/.test(ui) && /I sent it/.test(ui), 'the app asks for the address and explains why');
  ok(!/sms|text message to the shop|call the shop for you/i.test(ui), 'no cold texts or AI calls in the email flow');
  ok(/<SenderForm/.test(read('../src/pages/Shops.tsx')) && /<ShopEmails/.test(read('../src/pages/Shops.tsx')), 'cold email is on the Shops page');
}

console.log(`pipeline: ${n} checks passed`);
