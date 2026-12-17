// Real activity for the dashboard chart, counted from the operator's own shop list. Nothing here is generated or
// estimated: every point is a count of things that happened, read from the dates saved on each shop.
// Pure functions, erasable TypeScript, tested in scripts/test-activity.mjs.
import { STAGE_LABEL, type Shop, type Stage } from './shops.ts';

export type RangeKey = '1D' | '1W' | '1M' | '3M' | 'YTD' | 'ALL';
export const RANGES: RangeKey[] = ['1D', '1W', '1M', '3M', 'YTD', 'ALL'];

export type Metric = 'added' | 'contacted' | 'meeting' | 'live';
export const METRICS: { id: Metric; label: string; noun: string }[] = [
  { id: 'added', label: 'Shops added', noun: 'shops added' },
  { id: 'contacted', label: 'Contacted', noun: 'shops contacted' },
  { id: 'meeting', label: 'Demos set', noun: 'demos set' },
  { id: 'live', label: 'Live', noun: 'shops gone live' },
];

export interface Pt {
  label: string;
  value: number;
}

const DAY = 86400000;
const MAX_DAYS = 730;
const fmtDay = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const fmtHour = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Times something happened for one metric. Stage moves come from the dated note setStage writes. */
export function eventTimes(shops: Shop[], metric: Metric): number[] {
  const out: number[] = [];
  for (const s of shops) {
    if (metric === 'added') {
      const t = Date.parse(s.at);
      if (Number.isFinite(t)) out.push(t);
      continue;
    }
    const text = `Moved to ${STAGE_LABEL[metric as Stage]}.`;
    // Count a shop once per metric, at the first time it reached that stage.
    let first = Infinity;
    for (const n of s.notes) {
      if (n.text !== text) continue;
      const t = Date.parse(n.at);
      if (Number.isFinite(t) && t < first) first = t;
    }
    if (first !== Infinity) out.push(first);
  }
  return out;
}

function daysFor(r: RangeKey, today: Date, earliest: number | null): number {
  if (r === '1D') return 1;
  if (r === '1W') return 7;
  if (r === '1M') return 30;
  if (r === '3M') return 90;
  if (r === 'YTD') return Math.round((+startOfDay(today) - +new Date(today.getFullYear(), 0, 1)) / DAY) + 1;
  if (earliest === null) return 30;
  return Math.min(MAX_DAYS, Math.max(7, Math.round((+startOfDay(today) - +startOfDay(new Date(earliest))) / DAY) + 1));
}

/**
 * Points for the chart: one per hour for 1D, one per day otherwise. total is the count inside the range;
 * prevTotal the count in the same length of time just before it (null for ALL, which has nothing before it).
 */
export function activityRange(shops: Shop[], metric: Metric, r: RangeKey, today = new Date()) {
  const times = eventTimes(shops, metric);
  const earliest = times.length ? Math.min(...times) : null;
  const n = daysFor(r, today, earliest);
  let points: Pt[];
  let from: number;
  let span: number;
  if (r === '1D') {
    from = +startOfDay(today);
    span = DAY;
    points = Array.from({ length: 24 }, (_, h) => ({ label: fmtHour(h), value: 0 }));
    for (const t of times) if (t >= from && t < from + DAY) points[new Date(t).getHours()].value++;
  } else {
    from = +startOfDay(today) - (n - 1) * DAY;
    span = n * DAY;
    points = Array.from({ length: n }, (_, i) => ({ label: fmtDay(new Date(from + i * DAY)), value: 0 }));
    for (const t of times) {
      if (t < from || t >= from + span) continue;
      const i = Math.floor((+startOfDay(new Date(t)) - from) / DAY);
      if (i >= 0 && i < n) points[i].value++;
    }
  }
  const total = points.reduce((a, p) => a + p.value, 0);
  const prevTotal = r === 'ALL' ? null : times.filter((t) => t >= from - span && t < from).length;
  return { points, total, prevTotal, any: times.length > 0 };
}

export const compareLabel = (r: RangeKey) =>
  r === '1D' ? 'vs yesterday' : r === '1W' ? 'vs the week before' : r === '1M' ? 'vs the month before' : r === '3M' ? 'vs the 3 months before' : r === 'YTD' ? 'vs the same days before' : 'since your first shop';

export const cumulative = (pts: Pt[]) => {
  let run = 0;
  return pts.map((p) => (run += p.value));
};

/** Round axis ticks. For counts, steps are whole numbers so the axis never shows 0.5 of a shop. */
export function niceTicks(min: number, max: number, count = 5, whole = false) {
  if (min === max) max = min + (whole ? 4 : 1);
  const span = max - min;
  const raw = span / (count - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  let step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  if (whole) step = Math.max(1, Math.round(step));
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(+v.toFixed(6));
  return out;
}
