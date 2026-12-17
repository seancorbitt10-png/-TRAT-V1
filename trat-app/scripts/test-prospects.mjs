// Prospect finding (WS6): the mock source, the Google Places adapter (fake fetch), and that nothing calls out without a key.
// Run: node scripts/test-prospects.mjs
import { readFileSync } from 'node:fs';
import { handleProspects, mockSource, googlePlacesSource, prospectSource, COMPLIANCE } from '../server/prospects.ts';
import { memoryUsage } from '../server/usage.ts';

let n = 0;
const fails = [];
const ok = (c, m) => { n++; if (!c) fails.push(m); };
const rnd = (k) => Array.from(crypto.getRandomValues(new Uint8Array(k)), (x) => 'abcdefghjkmnpqrstuvwxyz'[x % 23]).join('');
const KEY = 'gp' + rnd(30);
const calls = [];
let places = { places: [{ displayName: { text: 'Bright Smile Dental' }, websiteUri: 'https://brightsmile.example', nationalPhoneNumber: '(555) 010-0100', formattedAddress: '1 Main St' }, { displayName: { text: 'No Site Dental' } }, { websiteUri: 'javascript:alert(1)' }, { displayName: { text: 'Bad Link' }, websiteUri: 'javascript:alert(1)' }] };
let status = 200;
const fetcher = async (url, init) => {
  calls.push({ url, init });
  if (url.includes('/auth/v1/user')) return init.headers.authorization === 'Bearer good' ? { ok: true, status: 200, json: async () => ({ id: 'u1' }) } : { ok: false, status: 401, json: async () => ({}) };
  if (url.startsWith('https://places.googleapis.com/')) return { ok: status === 200, status, json: async () => places };
  return { ok: false, status: 404, json: async () => ({}) };
};
const auth = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_ANON_KEY: 'anon' };
const usage = memoryUsage();
const q = { category: 'dentists', place: 'Woodstock, GA' };

// no key: off, and no network
ok(prospectSource({}) === null && prospectSource({ GOOGLE_PLACES_API_KEY: '  ' }) === null, 'no key, no source');
let r = await handleProspects({ method: 'GET', body: null }, {}, fetcher);
ok(r.status === 200 && r.body.enabled === false, 'GET says off');
r = await handleProspects({ method: 'POST', token: 'good', body: q }, auth, fetcher, { usage });
ok(r.status === 503 && r.body.error === 'not_available', 'POST refused without a key');
ok(calls.length === 0, 'no network call of any kind without the key');

// with key
const env = { ...auth, GOOGLE_PLACES_API_KEY: KEY };
r = await handleProspects({ method: 'GET', body: null }, env, fetcher);
ok(r.body.enabled === true, 'GET says on with a key');
r = await handleProspects({ method: 'POST', token: 'good', body: q }, { GOOGLE_PLACES_API_KEY: KEY }, fetcher, { usage });
ok(r.status === 503 && r.body.error === 'sign_in_not_configured', 'never open to anonymous visitors');
r = await handleProspects({ method: 'POST', token: 'bad', body: q }, env, fetcher, { usage });
ok(r.status === 401, 'sign-in required');
r = await handleProspects({ method: 'POST', token: 'good', body: { category: '', place: 'x' } }, env, fetcher, { usage });
ok(r.status === 400, 'category and place required');
r = await handleProspects({ method: 'POST', token: 'good', body: q }, env, fetcher, { usage });
const g = calls.find((c) => c.url.includes('places.googleapis.com'));
ok(r.status === 200 && r.body.source === 'google_places', 'search works');
ok(g.url === 'https://places.googleapis.com/v1/places:searchText' && g.init.headers['x-goog-api-key'] === KEY && /displayName/.test(g.init.headers['x-goog-fieldmask']), 'official Text Search with a field mask');
ok(JSON.parse(g.init.body).textQuery === 'dentists in Woodstock, GA', 'query built from category and place');
ok(r.body.prospects.length === 3 && r.body.prospects[0].name === 'Bright Smile Dental' && r.body.prospects[0].website === 'https://brightsmile.example', 'only listings with a name, fields from the source');
ok(r.body.prospects.every((p) => !p.website || p.website.startsWith('http')), 'unsafe links dropped');
ok(r.body.reminders.join(' ').includes('CAN-SPAM') && r.body.reminders.join(' ').includes('Do Not Call') && r.body.reminders.join(' ').includes('TCPA'), 'compliance reminders included');
ok(/not stored/i.test(r.body.terms), "source's terms shown");
ok(!JSON.stringify(r.body).includes(KEY), 'key never in the response');
status = 500;
r = await handleProspects({ method: 'POST', token: 'good', body: q }, env, fetcher, { usage });
ok(r.status === 502 && r.body.error === 'source_error', 'source errors reported plainly');
status = 200;
r = await handleProspects({ method: 'POST', token: 'good', body: q }, { ...env, AGENT_PAUSED: '1' }, fetcher, { usage });
ok(r.status === 503, 'operator kill switch stops searches');

// daily allowance: searches count against it
const capped = memoryUsage();
const env2 = { ...env, AGENT_USER_DAILY_CAP: '2' };
await handleProspects({ method: 'POST', token: 'good', body: q }, env2, fetcher, { usage: capped });
await handleProspects({ method: 'POST', token: 'good', body: q }, env2, fetcher, { usage: capped });
const before = calls.length;
r = await handleProspects({ method: 'POST', token: 'good', body: q }, env2, fetcher, { usage: capped });
ok(r.status === 429 && calls.filter((c) => c.url.includes('places')).length === calls.slice(0, before).filter((c) => c.url.includes('places')).length, 'over the allowance: refused before the paid call');

// mock source
const m = await mockSource.search(q, fetcher);
ok(m.prospects.every((p) => p.name.includes('(not real)')) && /not real/.test(m.terms), 'mock results say they are not real');

// UI: unlocked only when configured
const ui = readFileSync(new URL('../src/components/ProspectFinder.tsx', import.meta.url), 'utf8');
ok(ui.includes('prospectsEnabled()') && ui.includes('Not available yet.') && ui.includes('lockedReason'), 'UI shows the honest locked message unless the source is on');
ok(!/patchWork|addArtifact/.test(ui), 'results are shown, not saved');
ok(COMPLIANCE.length >= 4, 'reminders list');

if (fails.length) { console.error(fails.map((x) => '  x ' + x).join('\n')); process.exit(1); }
console.log(`prospects ok: ${n} checks`);
