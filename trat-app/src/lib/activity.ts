// Real activity for the home chart, counted on the server from what happened: emails sent, replies, customers answered,
// clients and payments. Nothing here is generated or estimated: every point is a count of things that happened.
// Pure functions, erasable TypeScript, tested in scripts/test-activity.mjs.

/** One count from the server: what happened (k), for which business copy (i), in which hour (t), how many (n). */
export interface StatRow { k: string; i: string; t: string; n: number }

export type RangeKey = '1D' | '1W' | '1M' | '3M' | 'YTD' | 'ALL';
export const RANGES: RangeKey[] = ['1D', '1W', '1M', '3M', 'YTD', 'ALL'];

export type Metric = 'emails' | 'replies' | 'booked' | 'clients' | 'answers' | 'paid';
export const METRICS: { id: Metric; label: string; noun: string; one: string; money?: boolean }[] = [
  { id: 'emails', label: 'Emails sent', noun: 'emails sent', one: 'email sent' },
  { id: 'replies', label: 'Replies', noun: 'replies', one: 'reply' },
  { id: 'booked', label: 'Calls booked', noun: 'calls booked', one: 'call booked' },
  { id: 'clients', label: 'New clients', noun: 'new clients', one: 'new client' },
  { id: 'answers', label: 'Customers answered', noun: 'messages to clients\u2019 customers', one: 'message to a client\u2019s customer' },
  { id: 'paid', label: 'Paid to you', noun: 'paid to you', one: 'paid to you', money: true },
];

export interface Pt {
  label: string;
  value: number;
}
export interface Ev { t: number; n: number }

const DAY = 86400000;
const MAX_DAYS = 730;
const fmtDay = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const fmtHour = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** What the server counted for one metric, for one business copy or for all of them. Money comes in cents and leaves in dollars. */
export function eventsOf(rows: StatRow[], metric: Metric, instance = ''): Ev[] {
  const scale = METRICS.find((m) => m.id === metric)?.money ? 100 : 1;
  const out: Ev[] = [];
  for (const r of rows) {
    if (r.k !== metric || (instance && r.i !== instance)) continue;
    const t = Date.parse(r.t);
    const n = Number(r.n);
    if (Number.isFinite(t) && Number.isFinite(n)) out.push({ t, n: n / scale });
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
export function activityRange(events: Ev[], r: RangeKey, today = new Date()) {
  const earliest = events.length ? Math.min(...events.map((e) => e.t)) : null;
  const n = daysFor(r, today, earliest);
  let points: Pt[];
  let from: number;
  let span: number;
  if (r === '1D') {
    from = +startOfDay(today);
    span = DAY;
    points = Array.from({ length: 24 }, (_, h) => ({ label: fmtHour(h), value: 0 }));
    for (const { t, n: k } of events) if (t >= from && t < from + DAY) points[new Date(t).getHours()].value += k;
  } else {
    from = +startOfDay(today) - (n - 1) * DAY;
    span = n * DAY;
    points = Array.from({ length: n }, (_, i) => ({ label: fmtDay(new Date(from + i * DAY)), value: 0 }));
    for (const { t, n: k } of events) {
      if (t < from || t >= from + span) continue;
      const i = Math.round((+startOfDay(new Date(t)) - from) / DAY);
      if (i >= 0 && i < n) points[i].value += k;
    }
  }
  const total = points.reduce((a, p) => a + p.value, 0);
  const prevTotal = r === 'ALL' ? null : events.reduce((a, e) => a + (e.t >= from - span && e.t < from ? e.n : 0), 0);
  return { points, total, prevTotal, any: events.length > 0 };
}

export const compareLabel = (r: RangeKey) =>
  r === '1D' ? 'vs yesterday' : r === '1W' ? 'vs the week before' : r === '1M' ? 'vs the month before' : r === '3M' ? 'vs the 3 months before' : r === 'YTD' ? 'vs the same days before' : 'since the start';

export const cumulative = (pts: Pt[]) => {
  let run = 0;
  return pts.map((p) => (run += p.value));
};

/** Round axis ticks. For counts, steps are whole numbers so the axis never shows 0.5 of an email. */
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
