// Real activity for the home chart, counted on the server from what happened: emails sent, replies, customers answered,
// clients and payments. Nothing here is generated or estimated: every point is a count of things that happened.
// Pure functions, erasable TypeScript, tested in scripts/test-activity.mjs.

/** One count from the server: what happened (k), for which business copy (i), in which hour (t), how many (n). */
export interface StatRow { k: string; i: string; t: string; n: number }

export type RangeKey = '1D' | '7D' | '30D' | '90D' | 'YTD' | 'All';
export const RANGES: RangeKey[] = ['1D', '7D', '30D', '90D', 'YTD', 'All'];
/** Two days picked on the calendar, both counted, as YYYY-MM-DD in the person's own time zone. */
export interface Span { from: string; to: string }
export type Range = RangeKey | Span;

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

/** YYYY-MM-DD for a day in the person's own time zone, and back. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dayOf = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const daysBetween = (a: Date, b: Date) => Math.round((+startOfDay(b) - +startOfDay(a)) / DAY);

/** The last day of a range and how many days it covers. */
function frame(r: Range, today: Date, earliest: number | null): { end: Date; n: number } {
  if (typeof r === 'object') return { end: startOfDay(dayOf(r.to)), n: Math.min(MAX_DAYS, Math.max(1, daysBetween(dayOf(r.from), dayOf(r.to)) + 1)) };
  const end = startOfDay(today);
  if (r === '1D') return { end, n: 1 };
  if (r === '7D') return { end, n: 7 };
  if (r === '30D') return { end, n: 30 };
  if (r === '90D') return { end, n: 90 };
  if (r === 'YTD') return { end, n: daysBetween(new Date(today.getFullYear(), 0, 1), today) + 1 };
  return { end, n: earliest === null ? 30 : Math.min(MAX_DAYS, Math.max(7, daysBetween(new Date(earliest), today) + 1)) };
}

/**
 * Points for the chart: one per hour for one day, one per day otherwise. total is the count inside the range;
 * prevTotal the count in the same length of time just before it (null for All, which has nothing before it).
 */
export function activityRange(events: Ev[], r: Range, today = new Date()) {
  const earliest = events.length ? Math.min(...events.map((e) => e.t)) : null;
  const { end, n } = frame(r, today, earliest);
  const first = addDays(end, 1 - n);
  const hourly = n === 1;
  const points: Pt[] = hourly ? Array.from({ length: 24 }, (_, h) => ({ label: fmtHour(h), value: 0 })) : Array.from({ length: n }, (_, i) => ({ label: fmtDay(addDays(first, i)), value: 0 }));
  let prev = 0;
  for (const { t, n: k } of events) {
    const at = new Date(t);
    const i = daysBetween(first, at);
    if (i >= 0 && i < n) points[hourly ? at.getHours() : i].value += k;
    else if (i < 0 && i >= -n) prev += k;
  }
  const total = points.reduce((a, p) => a + p.value, 0);
  return { points, total, prevTotal: r === 'All' ? null : prev, any: events.length > 0 };
}

/**
 * The money chart. For a range of n days each point is what was paid in the n days that end there, so the line starts
 * at the previous period's total, ends at this one's, and the difference between them is the change shown above it.
 * One day works the same way by the hour. YTD and All count up from their first day.
 */
export function moneyRange(events: Ev[], r: Range, now = new Date()) {
  const earliest = events.length ? Math.min(...events.map((e) => e.t)) : null;
  const any = events.length > 0;
  const { end, n } = frame(r, now, earliest);
  const points: Pt[] = [];
  const run: number[] = [];
  if (r === 'YTD' || r === 'All') {
    const a = activityRange(events, r, now);
    let sum = 0;
    for (const p of a.points) run.push((sum = cents(sum + p.value)));
    return { points: a.points, run, total: cents(a.total), prevTotal: a.prevTotal === null ? null : cents(a.prevTotal), any };
  }
  if (n === 1) {
    const today = typeof r !== 'object';
    // Today: the last 24 hours. A day from the calendar: midnight to midnight.
    const to = today ? Math.floor(+now / HOUR) * HOUR + HOUR : +addDays(end, 1);
    for (let i = 0; i <= 24; i++) {
      const edge = to - (24 - i) * HOUR;
      points.push({ label: fmtHour(new Date(edge).getHours()), value: sumIn(events, edge - HOUR, edge) });
      run.push(sumIn(events, edge - DAY, edge));
    }
  } else {
    for (let i = 0; i <= n; i++) {
      const d = addDays(end, i - n);
      const next = +addDays(d, 1);
      points.push({ label: fmtDay(d), value: sumIn(events, +d, next) });
      run.push(sumIn(events, +addDays(d, 1 - n), next));
    }
  }
  return { points, run, total: run[run.length - 1], prevTotal: run[0], any };
}
const HOUR = 3600000;
const cents = (v: number) => Math.round(v * 100) / 100;
const sumIn = (events: Ev[], from: number, to: number) => cents(events.reduce((a, e) => a + (e.t >= from && e.t < to ? e.n : 0), 0));

/** The words after the change: "vs. previous 30 days". */
export const versus = (r: Range) =>
  typeof r === 'object' ? ((n) => `vs. the ${n === 1 ? 'day' : `${n} days`} before`)(daysBetween(dayOf(r.from), dayOf(r.to)) + 1)
    : r === '1D' ? 'vs. previous 24 hours' : r === 'YTD' ? 'vs. the same days before' : r === 'All' ? 'since your first payment' : `vs. previous ${parseInt(r, 10)} days`;
/** How a range is named to someone who can't see which button is lit. */
export const rangeName = (r: Range) => (typeof r === 'object' ? (r.from === r.to ? fmtDay(dayOf(r.from)) : `${fmtDay(dayOf(r.from))} to ${fmtDay(dayOf(r.to))}`) : r === 'All' ? 'all time' : r === 'YTD' ? 'this year' : r === '1D' ? 'the last 24 hours' : `the last ${parseInt(r, 10)} days`);

/** A change as the dashboard writes it: "+12.84%". Null when there is nothing before it to compare with. */
export function change(total: number, prev: number | null): { pct: number | null; diff: number } | null {
  if (prev === null) return null;
  return { diff: cents(total - prev), pct: prev > 0 ? ((total - prev) / prev) * 100 : null };
}
export const usd = (v: number) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export const signed = (v: number, text: string) => (v > 0 ? '+' : v < 0 ? '-' : '') + text;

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
