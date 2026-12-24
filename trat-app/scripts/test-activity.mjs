// The home chart counts what the server recorded and nothing else.
import { readFileSync } from 'node:fs';
import { activityRange, eventsOf, METRICS, niceTicks, RANGES } from '../src/lib/activity.ts';

let n = 0;
const ok = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } n++; };

const today = new Date(2026, 11, 17, 15, 0, 0);
const iso = (d, h = 10) => new Date(2026, 11, 17 - d, h).toISOString();

ok(RANGES.join() === '1D,1W,1M,3M,YTD,ALL', 'stock-style ranges');
let r = activityRange([], '1M', today);
ok(r.points.length === 30 && r.total === 0 && !r.any && r.points.every((p) => p.value === 0), 'nothing yet: 30 empty days and nothing invented');
ok(activityRange([], 'ALL', today).prevTotal === null, 'ALL has nothing before it');

const rows = [
  ...[[0, 3], [2, 5], [10, 2], [40, 4], [400, 1]].map(([d, k]) => ({ k: 'emails', i: 'a', t: iso(d), n: k })),
  { k: 'emails', i: 'b', t: iso(0, 11), n: 10 },
  { k: 'paid', i: 'a', t: iso(1), n: 22410 },
  { k: 'emails', i: 'a', t: 'not a date', n: 9 },
];
const a = eventsOf(rows, 'emails', 'a');
ok(a.length === 5, 'one business at a time, and rows with a broken date are left out');
r = activityRange(a, '1W', today);
ok(r.points.length === 7 && r.total === 8 && r.points[6].value === 3 && r.points[4].value === 5, 'week: today and two days ago');
ok(r.prevTotal === 2, 'the week before holds what happened 10 days ago');
r = activityRange(eventsOf(rows, 'emails'), '1D', today);
ok(r.points.length === 24 && r.total === 13 && r.points[10].value === 3 && r.points[11].value === 10, '1D is hourly, across every business');
ok(activityRange(a, '1M', today).total === 10, 'month');
ok(activityRange(a, '3M', today).total === 14, '3 months');
ok(activityRange(a, 'YTD', today).total === 14, 'year to date leaves out last year');
const all = activityRange(a, 'ALL', today);
ok(all.total === 15 && all.points.length === 401, 'all time starts at the first event');
ok(activityRange(eventsOf(rows, 'paid'), '1W', today).total === 224.1, 'money arrives in cents and shows in dollars');
ok(METRICS.filter((m) => m.money).map((m) => m.id).join() === 'paid', 'only real payments are shown as money');
ok(activityRange(eventsOf(rows, 'clients'), '1W', today).total === 0, 'no clients, nothing shown');

ok(niceTicks(0, 3, 5, true).every((t) => Number.isInteger(t)), 'whole-number axis');
ok(niceTicks(0, 0, 5, true).length >= 2, 'empty chart still has an axis');

const dash = readFileSync(new URL('../src/pages/Dashboard.tsx', import.meta.url), 'utf8');
ok(!/Math\.random|mulberry|demo data|DEMO_IDS/i.test(dash + readFileSync(new URL('../src/lib/activity.ts', import.meta.url), 'utf8')), 'no generated or demo numbers');
ok(/No \$\{m\.noun\} yet/.test(dash) && /only ever shows what really happened/.test(dash), 'the empty chart says it is empty');
ok(dash.includes('RangeBar') && dash.indexOf('<PerfChart') < dash.indexOf('<RangeBar'), 'range bar sits under the chart');
const bgSrc = readFileSync(new URL('../src/components/Rosette.tsx', import.meta.url), 'utf8');
ok(!/pointermove|requestAnimationFrame|canvas/.test(bgSrc), 'background is still: no hover lift or glow');
const nav = readFileSync(new URL('../src/components/Layout.tsx', import.meta.url), 'utf8');
ok(!/'\/(automation|results|content|finance)'/.test(nav), 'sidebar trimmed');

console.log(`dashboard activity ok: ${n} checks`);
