// The dashboard chart counts real events from the shop list and nothing else.
import { readFileSync } from 'node:fs';
import { activityRange, eventTimes, niceTicks, RANGES } from '../src/lib/activity.ts';
import { addShop, setStage } from '../src/lib/shops.ts';

let n = 0;
const ok = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } n++; };

const today = new Date(2026, 11, 17, 15, 0, 0);
const iso = (d, h = 10) => new Date(2026, 11, 17 - d, h).toISOString();

ok(RANGES.join() === '1D,1W,1M,3M,YTD,ALL', 'stock-style ranges');
let r = activityRange([], 'added', '1M', today);
ok(r.points.length === 30 && r.total === 0 && !r.any && r.points.every((p) => p.value === 0), 'no shops: 30 empty days and nothing invented');
ok(activityRange([], 'added', 'ALL', today).prevTotal === null, 'ALL has nothing before it');

let shops = [];
for (const [name, d] of [['A', 0], ['B', 2], ['C', 10], ['D', 40], ['E', 400]]) {
  const res = addShop(shops, { name, phone: String(d) }, iso(d));
  shops = res.shops;
}
r = activityRange(shops, 'added', '1W', today);
ok(r.points.length === 7 && r.total === 2 && r.points[6].value === 1 && r.points[4].value === 1, 'week: today and two days ago');
ok(r.prevTotal === 1, 'the week before holds the shop added 10 days ago');
r = activityRange(shops, 'added', '1D', today);
ok(r.points.length === 24 && r.total === 1 && r.points[10].value === 1, '1D is hourly');
ok(activityRange(shops, 'added', '1M', today).total === 3, 'month');
ok(activityRange(shops, 'added', '3M', today).total === 4, '3 months');
ok(activityRange(shops, 'added', 'YTD', today).total === 4, 'year to date leaves out last year');
const all = activityRange(shops, 'added', 'ALL', today);
ok(all.total === 5 && all.points.length === 401, 'all time starts at the first shop');

const id = shops.find((s) => s.name === 'B').id;
shops = setStage(shops, id, 'contacted', iso(1));
shops = setStage(shops, id, 'new', iso(1, 11));
shops = setStage(shops, id, 'contacted', iso(0));
ok(eventTimes(shops, 'contacted').length === 1, 'a shop counts once per stage, at the first time');
ok(activityRange(shops, 'contacted', '1W', today).points[5].value === 1, 'stage moves are counted on their day');
ok(activityRange(shops, 'live', '1W', today).total === 0, 'nothing live, nothing shown');

ok(niceTicks(0, 3, 5, true).every((t) => Number.isInteger(t)), 'whole-number axis');
ok(niceTicks(0, 0, 5, true).length >= 2, 'empty chart still has an axis');

const dash = readFileSync(new URL('../src/pages/Dashboard.tsx', import.meta.url), 'utf8');
ok(!/Math\.random|mulberry|demo data|DEMO_IDS/i.test(dash + readFileSync(new URL('../src/lib/activity.ts', import.meta.url), 'utf8')), 'no generated or demo numbers');
ok(dash.includes('RangeBar') && dash.indexOf('<PerfChart') < dash.indexOf('<RangeBar'), 'range bar sits under the chart');
const bgSrc = readFileSync(new URL('../src/components/TopoBackground.tsx', import.meta.url), 'utf8');
ok(!/pointermove|requestAnimationFrame|canvas/.test(bgSrc), 'background is still: no hover lift or glow');
const nav = readFileSync(new URL('../src/components/Layout.tsx', import.meta.url), 'utf8');
ok(!/'\/(automation|results|content|finance)'/.test(nav), 'sidebar trimmed');

console.log(`dashboard activity ok: ${n} checks`);
