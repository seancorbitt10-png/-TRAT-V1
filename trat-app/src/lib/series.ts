// Demo-only data. Numbers are generated, kept deliberately modest, and always labeled as demo in the UI.
export type RangeKey = '1D' | '7D' | '30D' | '90D' | 'YTD' | 'All';
export const RANGES: RangeKey[] = ['1D', '7D', '30D', '90D', 'YTD', 'All'];
export interface Pt {
  label: string;
  value: number;
}

const DAYS = 365;

function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** start = days since launch, base = starting daily revenue, growth = daily growth, cost = daily running cost */
const DEMO: Record<string, { start: number; base: number; growth: number; cost: number }> = {
  'resume-linkedin-rewrites': { start: 110, base: 1.4, growth: 0.009, cost: 0.2 },
  'gbp-management': { start: 95, base: 1.0, growth: 0.012, cost: 0.7 },
  'newsletter-management': { start: 70, base: 1.6, growth: 0.01, cost: 1.4 },
  'website-care-plan': { start: 60, base: 1.2, growth: 0.011, cost: 1.3 },
  'klaviyo-shopify': { start: 120, base: 1.8, growth: 0.012, cost: 2.0 },
};
export const DEMO_IDS = Object.keys(DEMO);

const cache = new Map<string, number[]>();
/** Daily net (revenue minus running costs) for the last 365 days. Index 364 is today. */
export function dailyNet(id: string): number[] {
  const hit = cache.get(id);
  if (hit) return hit;
  const p = DEMO[id] ?? { start: 90, base: 0.5, growth: 0.01, cost: 0.5 };
  const rnd = mulberry32(hashStr(id));
  const out: number[] = [];
  for (let i = 0; i < DAYS; i++) {
    const age = DAYS - 1 - i; // days ago
    const t = p.start - age;
    if (t < 0) {
      out.push(0);
      continue;
    }
    const quiet = rnd() < 0.3;
    const rev = quiet ? 0 : p.base * Math.pow(1 + p.growth, t) * (0.4 + rnd() * 1.4) * 3;
    out.push(+(rev - p.cost).toFixed(2));
  }
  cache.set(id, out);
  return out;
}

const fmtDay = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const fmtHour = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`;

function daysFor(r: RangeKey, today: Date) {
  if (r === '1D') return 1;
  if (r === '7D') return 7;
  if (r === '30D') return 30;
  if (r === '90D') return 90;
  if (r === 'All') return DAYS;
  const start = new Date(today.getFullYear(), 0, 1);
  return Math.max(1, Math.round((+today - +start) / 86400000) + 1);
}

export function getRange(ids: string[], r: RangeKey, today = new Date()) {
  const all = new Array(DAYS).fill(0);
  for (const id of ids) dailyNet(id).forEach((v, i) => (all[i] += v));
  const n = Math.min(daysFor(r, today), DAYS);
  const cur = all.slice(DAYS - n);
  const prev = all.slice(Math.max(0, DAYS - 2 * n), DAYS - n);
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

  let points: Pt[];
  if (r === '1D') {
    const rnd = mulberry32(hashStr(ids.join('|') + 'hours'));
    const w = Array.from({ length: 24 }, () => 0.3 + rnd());
    const tw = sum(w);
    points = w.map((x, h) => ({ label: fmtHour(h), value: (cur[0] * x) / tw }));
  } else {
    points = cur.map((v, i) => {
      const d = new Date(today);
      d.setDate(d.getDate() - (n - 1 - i));
      return { label: fmtDay(d), value: v };
    });
  }
  const total = sum(cur);
  const prevTotal = prev.length === n ? sum(prev) : null;
  const pct = prevTotal !== null && prevTotal !== 0 ? ((total - prevTotal) / Math.abs(prevTotal)) * 100 : null;
  return { points, total, prevTotal, pct };
}

export const cumulative = (pts: Pt[]) => {
  let run = 0;
  return pts.map((p) => (run += p.value));
};

export function niceTicks(min: number, max: number, count = 5) {
  if (min === max) max = min + 1;
  const span = max - min;
  const raw = span / (count - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(+v.toFixed(6));
  return out;
}
