// The operator pipeline: open shop list, prospecting, outreach email, booking and billing.
import { readFileSync } from 'node:fs';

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

console.log(`pipeline: ${n} checks passed`);
