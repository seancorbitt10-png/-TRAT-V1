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

console.log(`pipeline: ${n} checks passed`);
