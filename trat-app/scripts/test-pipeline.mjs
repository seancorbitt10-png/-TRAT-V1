// The user pipeline: open shop list, prospecting, outreach email, booking and billing.
import { readFileSync } from 'node:fs';
import { fitScore, rankProspects, googlePlacesSource, FIT_NOTE } from '../server/prospects.ts';

let n = 0;
const ok = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } n++; };
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Prospects belong to each running business copy; the text-back test left with the parked missed-call business.
const shops = read('../src/pages/Shops.tsx');
const leads = read('../src/pages/Leads.tsx');
ok(!/Start missed-call recovery first/.test(shops + leads), 'no Start business step on Shops or Leads');
ok(/Start a business first/.test(shops) && /to="\/businesses"/.test(shops), 'with nothing running, Prospects points to Businesses');
ok(/<Find [^>]*copy=\{copy\}/.test(shops) && /queueCompanies\(/.test(shops), 'finding and emailing companies works for the business on screen');
ok(/instanceId: copy\.instanceId/.test(shops), 'cold email knows which business it offers');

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
ok(/Overture Maps Foundation/.test(shops), 'the page says where company details come from');


// Cold email: AI drafts, the user sends one at a time, unsubscribe and address required, off by default.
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

  // Sending, inboxes, replies and unsubscribes are tested in test-cold.mjs.
  const api = read('../api/leads.ts');
  ok(/op === 'unsub'/.test(api), 'the unsubscribe link is public');
  const schema = read('../supabase/schema.sql');
  ok(/create table if not exists public\.outreach_messages/.test(schema) && /create table if not exists public\.outreach_optouts/.test(schema), 'outreach tables in the schema');
  const ui = read('../src/components/Setup.tsx') + shops;
  ok(/Mailing address/.test(ui) && /US email law/.test(ui), 'the app asks for the address and explains why');
  ok(/Approve these emails/.test(ui) && /Send the emails yourself instead/.test(ui), 'emails are approved by the user, who can also send them by hand');
  ok(/Recommended/.test(ui) && /With a short call from you/.test(ui) && /Fully by AI/.test(ui), 'set-up offers both ways to sign clients and recommends the call');
  ok(!/sms|text message to the shop|call the shop for you/i.test(ui), 'no cold texts or AI calls in the email flow');
}


// Booking the 15-minute call.
{
  const B = await import('../src/lib/booking.ts');
  const K = await import('../server/booking.ts');
  ok(new Date(B.zonedToUtc(2026, 11, 18, 540, 'America/New_York')).toISOString() === '2026-12-18T14:00:00.000Z', '9 AM Eastern in winter');
  ok(new Date(B.zonedToUtc(2026, 6, 1, 540, 'America/New_York')).toISOString() === '2026-07-01T13:00:00.000Z', '9 AM Eastern in summer');
  ok(new Date(B.zonedToUtc(2026, 11, 18, 540, 'America/Los_Angeles')).toISOString() === '2026-12-18T17:00:00.000Z', '9 AM Pacific');
  const page = B.cleanPage({ slug: 'sean', name: 'Sean', tz: 'America/New_York', days: [1, 2, 3, 4, 5], start: 540, end: 600, enabled: true });
  ok(typeof page === 'object' && page.notice === 12, 'page accepted with default notice');
  ok(B.cleanPage({ ...page, slug: 'A b' }) === 'bad_slug' && B.cleanPage({ ...page, slug: 'admin' }) === 'reserved_slug' && B.cleanPage({ ...page, tz: 'Mars/Base' }) === 'bad_tz', 'bad link names and zones refused');
  ok(B.cleanPage({ ...page, start: 545 }) === 'bad_hours' && B.cleanPage({ ...page, days: [] }) === 'bad_days', 'hours on the quarter hour, at least one day');
  const fri = Date.parse('2026-12-18T15:00:00Z');
  const sl = B.openSlots(page, fri);
  ok(sl.length === 40 && new Date(sl[0]).toISOString() === '2026-12-21T14:00:00.000Z', 'weekday slots only, notice respected, 14 days ahead');
  ok(B.openSlots(page, fri, [sl[0]])[0] === sl[1], 'taken slots left out');

  const rowPage = { user_id: 'u1', slug: 'sean', name: 'Sean', tz: 'America/New_York', days: [1, 2, 3, 4, 5], start_min: 540, end_min: 600, notice_hours: 12, enabled: true };
  const db = (opts = {}) => {
    const calls = [];
    const f = async (url, init) => {
      calls.push({ url, init });
      if (url.includes('/auth/v1/user')) return init.headers.authorization === 'Bearer good' ? { ok: true, json: async () => ({ id: 'u1' }) } : { ok: false, json: async () => ({}) };
      if (url.includes('booking_pages?select=user_id&slug')) return { ok: true, json: async () => opts.owner ? [{ user_id: opts.owner }] : [] };
      if (url.includes('booking_pages?select')) return { ok: true, json: async () => (opts.noPage ? [] : [rowPage]) };
      if (url.includes('bookings?select=start_at')) return { ok: true, json: async () => opts.taken ?? [] };
      if (url.includes('bookings?select=id')) return { ok: true, json: async () => [] };
      if (url.endsWith('/rest/v1/bookings') && init.method === 'POST') return { ok: !opts.conflict, status: opts.conflict ? 409 : 201, json: async () => ({}) };
      return { ok: true, status: 201, json: async () => ({}) };
    };
    f.calls = calls;
    return f;
  };
  const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_ROLE_KEY: 's' };
  const q = (o) => new URLSearchParams(o);
  const req = (o) => ({ method: 'GET', op: '', token: '', ip: '9', query: q({}), body: null, now: fri, ...o });
  ok((await K.handleBooking(req({ op: 'book-slots', query: q({ slug: 'sean' }) }), {}, db())).body.error === 'not_configured', 'off without the database');
  const g = await K.handleBooking(req({ op: 'book-slots', query: q({ slug: 'sean' }) }), env, db());
  ok(g.status === 200 && g.body.slots.length === 40 && g.body.name === 'Sean' && !('user_id' in g.body), 'public slots, no user id exposed');
  ok((await K.handleBooking(req({ op: 'book-slots', query: q({ slug: 'nobody' }) }), env, db({ noPage: true }))).status === 404, 'closed or missing page is 404');
  K.resetBookingLimits();
  const good = { slug: 'sean', start: g.body.slots[0], name: 'Pat', email: 'pat@acme.example', phone: '', business: 'Acme', note: '', website: '' };
  let f = db();
  const b = await K.handleBooking(req({ method: 'POST', op: 'book', body: good }), env, f);
  ok(b.status === 200 && b.body.ok && f.calls.some((c) => c.url.endsWith('/rest/v1/bookings') && c.init.method === 'POST' && JSON.parse(c.init.body).page_user === 'u1'), 'a shop owner books an open slot');
  ok((await K.handleBooking(req({ method: 'POST', op: 'book', body: { ...good, start: '2026-12-21T14:05:00Z' } }), env, db())).body.error === 'slot_taken', 'only real slots can be booked');
  ok((await K.handleBooking(req({ method: 'POST', op: 'book', body: good }), env, db({ taken: [{ start_at: good.start }] }))).body.error === 'slot_taken', 'a taken slot is refused');
  ok((await K.handleBooking(req({ method: 'POST', op: 'book', body: good }), env, db({ conflict: true }))).body.error === 'slot_taken', 'a race lost to the database rule is refused');
  f = db();
  ok((await K.handleBooking(req({ method: 'POST', op: 'book', body: { ...good, website: 'x' } }), env, f)).status === 200 && !f.calls.some((c) => c.url.endsWith('/rest/v1/bookings')), 'bots get ok and nothing is saved');
  ok((await K.handleBooking(req({ method: 'POST', op: 'book', body: { ...good, email: 'nope' } }), env, db())).body.error === 'bad_request', 'email required');
  K.resetBookingLimits();
  for (let i = 0; i < 5; i++) await K.handleBooking(req({ method: 'POST', op: 'book', ip: '7', body: good }), env, db());
  ok((await K.handleBooking(req({ method: 'POST', op: 'book', ip: '7', body: good }), env, db())).body.error === 'rate_limited', '5 bookings per address per hour');
  ok((await K.handleBooking(req({ op: 'booking', token: 'bad' }), env, db())).status === 401, 'user side needs sign-in');
  ok((await K.handleBooking(req({ method: 'POST', op: 'booking-save', token: 'good', body: page }), env, db({ owner: 'u2' }))).body.error === 'slug_taken', "can't take someone else's link");
  f = db();
  ok((await K.handleBooking(req({ method: 'POST', op: 'booking-save', token: 'good', body: page }), env, f)).status === 200 && f.calls.some((c) => c.url.includes('booking_pages?on_conflict=user_id') && JSON.parse(c.init.body).user_id === 'u1'), 'user saves their own page');
  f = db();
  await K.handleBooking(req({ method: 'POST', op: 'booking-cancel', token: 'good', body: { id: '0b6f2f7e-1c1a-4d1e-9a7b-2b2f7e1c1a4d' } }), env, f);
  ok(f.calls.some((c) => c.init.method === 'PATCH' && c.url.includes('page_user=eq.u1')), 'cancel only touches your own bookings');
  const app = read('../src/App.tsx');
  ok(/path="book\/:slug"/.test(app) && /startsWith\('\/book\/'\)/.test(app), 'booking page is public');
  ok(/BOOKING_OPS/.test(read('../api/leads.ts')), 'booking shares the leads function');
  ok(/create table if not exists public\.bookings/.test(read('../supabase/schema.sql')) && /bookings_one_per_slot/.test(read('../supabase/schema.sql')), 'bookings table with one booking per slot');
  ok(/<BookingSetup/.test(read('../src/components/Setup.tsx')) && /<BookingSetup/.test(read('../src/pages/Settings.tsx')), 'booking setup is part of the business setup and in Settings');
}

// Plans and payment through Stripe, off until the keys are added.
{
  const S = await import('../server/billing.ts');
  const A = await import('../server/account.ts');
  const { createHmac } = await import('node:crypto');
  const U = '0b6f2f7e-1c1a-4d1e-9a7b-2b2f7e1c1a4d';
  const base = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_ROLE_KEY: 's' };
  const env = { ...base, STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_x', STRIPE_PRICE_GO: 'price_go', STRIPE_PRICE_PLUS: 'price_plus' };
  const db = (opts = {}) => {
    const calls = [];
    const f = async (url, init) => {
      calls.push({ url, init });
      if (url.includes('/auth/v1/user')) return init.headers.authorization === 'Bearer good' ? { ok: true, json: async () => ({ id: U, email: 'Sean@Example.com', email_confirmed_at: 'x' }) } : { ok: false, json: async () => ({}) };
      if (url.includes('profiles?select=plan')) return { ok: true, json: async () => [{ plan: 'free', stripe_customer: null, stripe_subscription: null, billing_status: null, ...(opts.profile || {}) }] };
      if (url.includes('api.stripe.com/v1/checkout/sessions')) return { ok: true, json: async () => ({ url: opts.badUrl ? 'https://evil.example/pay' : 'https://checkout.stripe.com/c/pay/cs_test_1' }) };
      if (url.includes('api.stripe.com/v1/billing_portal')) return { ok: true, json: async () => ({ url: 'https://billing.stripe.com/p/session/1' }) };
      if (url.includes('api.stripe.com/v1/subscriptions/')) return opts.stripeDown ? { ok: false, json: async () => ({ error: { code: 'api_error' } }) } : { ok: true, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({}) };
    };
    f.calls = calls;
    return f;
  };
  const sign = (payload, t, secret = 'whsec_x') => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex')}`;
  const now = 1_800_000_000;

  ok(!S.billingOn(base) && !S.billingOn({ ...env, STRIPE_PRICE_GO: '', STRIPE_PRICE_PLUS: '' }) && S.billingOn(env), 'billing is off until the keys and a price are added');
  ok((await S.handleBilling({ method: 'GET', op: 'billing', token: '', body: null }, base, db())).body.enabled === false, 'off: the app keeps the prototype plan switch');
  ok((await S.handleBilling({ method: 'POST', op: 'checkout', token: 'good', body: { plan: 'go' } }, base, db())).body.error === 'billing_off', 'off: no checkout');
  const st = await S.handleBilling({ method: 'GET', op: 'billing', token: 'good', body: null }, env, db());
  ok(st.body.enabled === true && st.body.plans.join() === 'go,plus' && st.body.plan === 'free', 'on: only plans with a Stripe price can be bought');

  let f = db();
  const co = await S.handleBilling({ method: 'POST', op: 'checkout', token: 'good', body: { plan: 'go' } }, env, f);
  const sc = f.calls.find((c) => c.url.includes('checkout/sessions'));
  ok(co.status === 200 && co.body.url.startsWith('https://checkout.stripe.com/'), 'checkout returns Stripe\'s own page');
  ok(sc && /price%5D=price_go/.test(sc.init.body) && sc.init.body.includes('subscription_data%5Bmetadata%5D%5Buser_id%5D=' + U) && sc.init.headers['idempotency-key'], 'checkout carries the price, the user and a double-click guard');
  ok((await S.handleBilling({ method: 'POST', op: 'checkout', token: 'good', body: { plan: 'pro' } }, env, db())).body.error === 'bad_plan', 'a plan without a price is refused');
  ok((await S.handleBilling({ method: 'POST', op: 'checkout', token: 'good', body: { plan: 'free' } }, env, db())).body.error === 'bad_plan', 'free is not bought');
  ok((await S.handleBilling({ method: 'POST', op: 'checkout', token: 'bad', body: { plan: 'go' } }, env, db())).status === 401, 'checkout needs sign-in');
  ok((await S.handleBilling({ method: 'POST', op: 'checkout', token: 'good', body: { plan: 'plus' } }, env, db({ profile: { stripe_subscription: 'sub_1', billing_status: 'active' } }))).body.error === 'already_subscribed', 'no second subscription; changes go through the portal');
  ok((await S.handleBilling({ method: 'POST', op: 'checkout', token: 'good', body: { plan: 'go' } }, env, db({ badUrl: true }))).body.error === 'stripe_error', 'only a checkout.stripe.com page is handed back');
  ok((await S.handleBilling({ method: 'POST', op: 'portal', token: 'good', body: {} }, env, db())).body.error === 'no_customer', 'portal needs a Stripe customer');
  ok((await S.handleBilling({ method: 'POST', op: 'portal', token: 'good', body: {} }, env, db({ profile: { stripe_customer: 'cus_1' } }))).body.url.startsWith('https://billing.stripe.com/'), 'portal returns Stripe\'s own page');

  const payload = JSON.stringify({ type: 'customer.subscription.updated', created: now, data: { object: { id: 'sub_1', customer: 'cus_1', status: 'active', metadata: { user_id: U }, items: { data: [{ price: { id: 'price_plus' } }] } } } });
  ok(await S.verifyStripe(payload, sign(payload, now), 'whsec_x', now), 'a real Stripe signature passes');
  ok(!(await S.verifyStripe(payload, sign(payload, now, 'whsec_other'), 'whsec_x', now)), 'a wrong secret fails');
  ok(!(await S.verifyStripe(payload, sign(payload, now - 600), 'whsec_x', now)), 'an old replayed notice fails');
  ok(!(await S.verifyStripe(payload + ' ', sign(payload, now), 'whsec_x', now)), 'a changed body fails');
  const quiet = () => {};
  ok((await S.handleStripeWebhook({ payload, signature: 'nope', nowSec: now }, env, db(), quiet)).body.error === 'bad_signature', 'unsigned notices change nothing');
  f = db();
  ok((await S.handleStripeWebhook({ payload, signature: sign(payload, now), nowSec: now }, env, f, quiet)).body.ok, 'signed notice accepted');
  const pt = f.calls.find((c) => c.init.method === 'PATCH');
  ok(pt && JSON.parse(pt.init.body).plan === 'plus' && pt.url.includes('user_id=eq.' + U) && pt.url.includes('billing_event_at'), 'the price sets the plan, and older notices never overwrite newer ones');
  const odd = JSON.stringify({ type: 'customer.subscription.updated', created: now, data: { object: { id: 'sub_1', status: 'active', metadata: { user_id: U }, items: { data: [{ price: { id: 'price_unknown' } }] } } } });
  f = db();
  await S.handleStripeWebhook({ payload: odd, signature: sign(odd, now), nowSec: now }, env, f, quiet);
  ok(!f.calls.some((c) => c.init.method === 'PATCH'), 'an unknown price never changes a plan');
  const gone = JSON.stringify({ type: 'customer.subscription.deleted', created: now, data: { object: { id: 'sub_1', customer: 'cus_1', status: 'canceled', metadata: {}, items: { data: [{ price: { id: 'price_plus' } }] } } } });
  f = db();
  await S.handleStripeWebhook({ payload: gone, signature: sign(gone, now), nowSec: now }, env, f, quiet);
  const gp = f.calls.find((c) => c.init.method === 'PATCH');
  ok(gp && JSON.parse(gp.init.body).plan === 'free' && gp.url.includes('stripe_customer=eq.cus_1') && decodeURIComponent(gp.url).includes('stripe_subscription.eq.sub_1'), 'a cancelled subscription drops to Free, only if it is the one on file');

  f = db({ profile: { stripe_subscription: 'sub_1' } });
  const del = await A.handleDeleteAccount({ method: 'DELETE', token: 'good', body: { confirm: 'DELETE' } }, env, f, quiet);
  const iSub = f.calls.findIndex((c) => c.url.includes('/subscriptions/sub_1') && c.init.method === 'DELETE');
  const iUser = f.calls.findIndex((c) => c.url.includes('/auth/v1/admin/users/'));
  ok(del.status === 200 && iSub >= 0 && iSub < iUser, 'deleting an account cancels the paid plan first');
  f = db({ profile: { stripe_subscription: 'sub_1' }, stripeDown: true });
  const kept = await A.handleDeleteAccount({ method: 'DELETE', token: 'good', body: { confirm: 'DELETE' } }, env, f, quiet);
  ok(kept.body.error === 'billing_cancel_failed' && !f.calls.some((c) => c.url.includes('/auth/v1/admin/users/')), 'if Stripe can\'t cancel, nothing is deleted');
  ok(/billing_cancel_failed/.test(read('../src/components/DeleteAccount.tsx')), 'the delete screen explains a failed cancel');

  const api = read('../api/account.ts');
  ok(/request\.text\(\)/.test(api) && /stripe-webhook/.test(api) && /stripe-signature/.test(api), 'the webhook reads the exact bytes Stripe signed');
  ok(/<PlanBilling \/>/.test(read('../src/pages/Settings.tsx')) && /window\.location\.assign/.test(read('../src/components/PlanBilling.tsx')), 'Settings sends people to Stripe to pay');
  ok(/grant update \(paused, updated_at\) on public\.profiles to authenticated/.test(read('../supabase/schema.sql')), 'people still cannot write their own plan');
  ok(/stripe_subscription/.test(read('../supabase/schema.sql')), 'billing columns in the schema');
  ok(/o\.sender = cleanSender/.test(read('../src/components/Sync.tsx')), 'email details load on every device');
}

console.log(`pipeline: ${n} checks passed`);
