// The home chart counts what the server recorded and nothing else.
import { readFileSync } from 'node:fs';
import { activityRange, change, eventsOf, METRICS, moneyRange, niceTicks, rangeName, RANGES, usd, versus } from '../src/lib/activity.ts';

let n = 0;
const ok = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } n++; };

const today = new Date(2026, 11, 17, 15, 0, 0);
const iso = (d, h = 10) => new Date(2026, 11, 17 - d, h).toISOString();

ok(RANGES.join() === '1D,7D,30D,90D,YTD,All', 'stock-style ranges');
let r = activityRange([], '30D', today);
ok(r.points.length === 30 && r.total === 0 && !r.any && r.points.every((p) => p.value === 0), 'nothing yet: 30 empty days and nothing invented');
ok(activityRange([], 'All', today).prevTotal === null, 'All has nothing before it');

const rows = [
  ...[[0, 3], [2, 5], [10, 2], [40, 4], [400, 1]].map(([d, k]) => ({ k: 'emails', i: 'a', t: iso(d), n: k })),
  { k: 'emails', i: 'b', t: iso(0, 11), n: 10 },
  { k: 'paid', i: 'a', t: iso(1), n: 22410 },
  { k: 'emails', i: 'a', t: 'not a date', n: 9 },
];
const a = eventsOf(rows, 'emails', 'a');
ok(a.length === 5, 'one business at a time, and rows with a broken date are left out');
r = activityRange(a, '7D', today);
ok(r.points.length === 7 && r.total === 8 && r.points[6].value === 3 && r.points[4].value === 5, 'week: today and two days ago');
ok(r.prevTotal === 2, 'the week before holds what happened 10 days ago');
r = activityRange(eventsOf(rows, 'emails'), '1D', today);
ok(r.points.length === 24 && r.total === 13 && r.points[10].value === 3 && r.points[11].value === 10, '1D is hourly, across every business');
ok(activityRange(a, '30D', today).total === 10, 'month');
ok(activityRange(a, '90D', today).total === 14, '3 months');
ok(activityRange(a, 'YTD', today).total === 14, 'year to date leaves out last year');
const all = activityRange(a, 'All', today);
ok(all.total === 15 && all.points.length === 401, 'all time starts at the first event');
ok(activityRange(eventsOf(rows, 'paid'), '7D', today).total === 224.1, 'money arrives in cents and shows in dollars');
ok(METRICS.filter((m) => m.money).map((m) => m.id).join() === 'paid', 'only real payments are shown as money');
ok(activityRange(eventsOf(rows, 'clients'), '7D', today).total === 0, 'no clients, nothing shown');

// The money chart: each point is what was paid in the days that end there.
const paid = [[1, 100], [6, 50], [7, 30], [12, 20], [45, 500]].map(([d, k]) => ({ t: Date.parse(iso(d)), n: k }));
let w = moneyRange(paid, '7D', today);
ok(w.total === 150 && w.prevTotal === 50, 'seven days, against the seven before');
ok(w.run[0] === w.prevTotal && w.run.at(-1) === w.total && w.points.length === 8, 'the line runs from the last period to this one');
ok(w.total === activityRange(paid, '7D', today).total && w.prevTotal === activityRange(paid, '7D', today).prevTotal, 'the same totals as the plain count');
for (const k of RANGES.slice(1)) ok(moneyRange(paid, k, today).total === activityRange(paid, k, today).total, `${k}: the amount and the counts agree`);
w = moneyRange(paid, 'All', today);
ok(w.total === 700 && w.prevTotal === null && w.run.every((v, i) => !i || v >= w.run[i - 1]), 'all time only climbs and compares with nothing');
w = moneyRange(paid, { from: '2026-12-05', to: '2026-12-10' }, today);
ok(w.total === 50 && w.prevTotal === 0, 'days picked on the calendar count both ends');
w = moneyRange([{ t: today.getTime() - 3600000, n: 12.34 }, { t: today.getTime() - 26 * 3600000, n: 5 }], '1D', today);
ok(w.total === 12.34 && w.prevTotal === 5, 'one day is the last 24 hours');
ok(moneyRange([], '30D', today).total === 0 && !moneyRange([], '30D', today).any, 'nothing paid shows as nothing');
ok(moneyRange([{ t: +today, n: 0.1 }, { t: +today, n: 0.2 }], '7D', today).total === 0.3, 'cents add up');
ok(change(150, 50).pct === 200 && change(150, 50).diff === 100 && change(150, 0).pct === null && change(150, null) === null, 'a change is never invented where there is nothing before it');
ok(usd(1234.5) === '$1,234.50' && versus('30D') === 'vs. previous 30 days' && rangeName({ from: '2026-12-05', to: '2026-12-10' }) === 'Dec 5 to Dec 10', 'words around the amount');

ok(niceTicks(0, 3, 5, true).every((t) => Number.isInteger(t)), 'whole-number axis');
ok(niceTicks(0, 0, 5, true).length >= 2, 'empty chart still has an axis');

const dash = readFileSync(new URL('../src/pages/Dashboard.tsx', import.meta.url), 'utf8');
ok(!/Math\.random|mulberry|demo data|DEMO_IDS/i.test(dash + readFileSync(new URL('../src/lib/activity.ts', import.meta.url), 'utf8')), 'no generated or demo numbers');
ok(/No client has paid yet/.test(dash) && /only ever shows what your clients really paid you/.test(dash), 'the empty chart says it is empty');
const more = readFileSync(new URL('../src/pages/Analytics.tsx', import.meta.url), 'utf8');
ok(!/Math\.random|mulberry|demo data/i.test(more) && /It only ever shows what really happened/.test(more), 'the analytics page invents nothing either');
for (const made of ['PhishTrace', 'AVERE', 'Kitchen IQ', '102,436', 'Sean']) ok(!(dash + more).includes(made), `the picture's sample (${made}) is not in the app`);
const bgSrc = readFileSync(new URL('../src/assets/contours.svg', import.meta.url), 'utf8');
ok(!/<animate|<script|<style/.test(bgSrc), 'the map lines behind the pages stand still');
const nav = readFileSync(new URL('../src/components/Layout.tsx', import.meta.url), 'utf8');
ok(!/'\/(automation|results|content|finance|agents)'/.test(nav), 'sidebar trimmed');

console.log(`dashboard activity ok: ${n} checks`);
