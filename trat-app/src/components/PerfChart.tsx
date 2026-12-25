import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { cumulative, niceTicks, usd, type Pt } from '../lib/activity';

const PAD = { t: 18, r: 1, b: 55 };

export type ChartMode = 'line' | 'candles' | 'bar';
export const plainCount = (v: number, money = false) =>
  money ? (Number.isInteger(v) ? '$' + v.toLocaleString('en-US') : usd(v)) : Math.abs(v) >= 10_000 ? `${+(v / 1000).toFixed(1)}k` : v.toLocaleString('en-US', { maximumFractionDigits: 0 });

/** A bar with its top corners rounded and its foot flat on the axis. */
const bar = (x: number, y: number, w: number, h: number) => {
  const r = Math.min(5, w / 2, h);
  return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`;
};

/** A soft line through every point that never rises above or drops below the real values between them. */
export function smooth(p: [number, number][]): string {
  if (p.length < 2) return p.length ? `M${p[0][0]} ${p[0][1]}` : '';
  const n = p.length;
  const d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0] || 1));
  const m = p.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  const f = (v: number) => +v.toFixed(1);
  let out = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (p[i + 1][0] - p[i][0]) / 3;
    out += `C${f(p[i][0] + h)} ${f(p[i][1] + m[i] * h)} ${f(p[i + 1][0] - h)} ${f(p[i + 1][1] - m[i + 1] * h)} ${f(p[i + 1][0])} ${f(p[i + 1][1])}`;
  }
  return out;
}

/** The small line on a business card: the same figures as the big chart, without the axes. */
export function Spark({ values, className = '' }: { values: number[]; className?: string }) {
  const id = useId();
  const W = 68;
  const H = 38;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  // At this size a day more or less can't be seen, so a long range is drawn with ten of its points.
  const at = values.length > 10 ? Array.from({ length: 10 }, (_, i) => values[Math.round((i * (values.length - 1)) / 9)]) : values;
  const pts = at.map((v, i): [number, number] => [2 + (i * (W - 4)) / Math.max(1, at.length - 1), hi === lo ? H - 3 : H - 3 - ((v - lo) / (hi - lo)) * (H - 6)]);
  const d = smooth(pts);
  return (
    <svg viewBox={`0 0 ${W} ${H + 12}`} className={className} aria-hidden focusable="false">
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#5a1fd0" stopOpacity="0.85" /><stop offset="1" stopColor="#2a0c70" stopOpacity="0" /></linearGradient></defs>
      {hi > lo && <path d={`${d}V${H + 12}H2Z`} fill={`url(#${id})`} />}
      <path d={d} fill="none" stroke="var(--chart)" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" opacity={hi > lo ? 1 : 0.45} />
    </svg>
  );
}

/**
 * The big chart. It plots only things that happened (src/lib/activity.ts). run is the figure at each point for Line and
 * Candles, and the running total when left out; Bar shows what each day or hour added on its own. It fills the height it
 * is given. Hover, touch or the arrow keys read any point.
 */
export function PerfChart({ points, run, mode, label, noun, money = false, unit = 'that day', runNoun }: { points: Pt[]; run?: number[]; mode: ChartMode; label: string; noun: string; money?: boolean; unit?: string; runNoun?: string }) {
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const [[w, H], setSize] = useState([1270, 190]);
  const [at, setAt] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const read = () => setSize([el.clientWidth || 1270, el.clientHeight || 190]);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => setAt(null), [points, mode]);

  const vals = useMemo(() => (mode === 'bar' ? points.map((p) => p.value) : (run ?? cumulative(points))), [points, run, mode]);
  const n = vals.length;
  const small = w < 620;
  const size = small ? 13.5 : 16.8;
  const ticks = useMemo(() => {
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    if (hi === lo) return hi === 0 ? niceTicks(0, money ? 500 : 5, 6, true) : niceTicks(0, hi, 6, true);
    // Bars start at zero, because their length is the figure. A line may start higher, as long as the axis says so.
    return niceTicks(mode === 'bar' ? 0 : lo, hi, H < 170 ? 5 : 6, !money || hi > 10);
  }, [vals, mode, money, H]);
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const left = Math.max(...ticks.map((t) => plainCount(t, money).length)) * size * 0.47 + 17;
  const iw = Math.max(10, w - left - PAD.r);
  const ih = Math.max(40, H - PAD.t - PAD.b);
  const y = (v: number) => PAD.t + ((hi - v) / (hi - lo || 1)) * ih;
  const y0 = PAD.t + ih;
  const band = iw / n;
  const x = (i: number) => (mode === 'line' ? left + (n <= 1 ? iw / 2 : (i * iw) / (n - 1)) : left + (i + 0.5) * band);
  const line = mode === 'line' ? smooth(vals.map((v, i): [number, number] => [x(i), y(v)])) : '';
  // A date under every fourth day or so, and always the last one.
  const every = Math.max(1, Math.ceil((n - 1) / (small ? 4 : w < 900 ? 6 : 8)));
  const xTicks = Array.from({ length: n }, (_, i) => i).filter((i) => i === n - 1 || (i % every === 0 && x(n - 1) - x(i) > size * (small ? 5.8 : 4.2)));

  const read = (e: React.PointerEvent<SVGRectElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setAt(Math.max(0, Math.min(n - 1, mode === 'line' ? Math.round((px / iw) * (n - 1)) : Math.floor(px / band))));
  };
  const onKey = (e: React.KeyboardEvent) => {
    const now = at ?? n - 1;
    const next = e.key === 'ArrowLeft' ? now - 1 : e.key === 'ArrowRight' ? now + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : e.key === 'Escape' ? -1 : NaN;
    if (Number.isNaN(next)) return;
    e.preventDefault();
    setAt(e.key === 'Escape' ? null : Math.max(0, Math.min(n - 1, next)));
  };
  const v = at === null ? null : vals[at];
  const dot = at ?? n - 1;

  return (
    <div ref={wrap} className="relative size-full min-h-0 rounded-lg" role="group" aria-label={`${label}. Use the left and right arrow keys to read each point.`} tabIndex={0} onKeyDown={onKey} onBlur={() => setAt(null)}>
      <svg width={w} height={H} role="img" aria-label={label} className="absolute inset-0 block overflow-visible">
        <defs>
          <linearGradient id={id + 'a'} x1="0" x2="0" y1={PAD.t} y2={y0} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#5f1fd8" stopOpacity="0.95" /><stop offset="0.35" stopColor="#4a18a8" stopOpacity="0.78" /><stop offset="0.72" stopColor="#290d62" stopOpacity="0.66" /><stop offset="1" stopColor="#10062a" stopOpacity="0.5" />
          </linearGradient>
          <filter id={id + 'g'} x="-5%" y="-40%" width="110%" height="180%"><feGaussianBlur stdDeviation="4.5" /></filter>
          <filter id={id + 'd'} x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="6" /></filter>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left - 3} x2={w - PAD.r} y1={y(t)} y2={y(t)} stroke="#fff" strokeOpacity={t === lo ? 0 : 0.135} />
            <text x={left - 17} y={y(t) + size * 0.37} textAnchor="end" fontSize={size} fontWeight={500} letterSpacing="-0.05em" fill="#ececee">{plainCount(t, money)}</text>
          </g>
        ))}
        {xTicks.map((i) => (
          <text key={i} x={i === n - 1 && mode === 'line' ? w + (small ? 0 : 8) : x(i) + (i === 0 && mode === 'line' ? (small ? 0 : 10) : 0)} y={y0 + size + 11} textAnchor={i === n - 1 && mode === 'line' ? 'end' : i === 0 && small ? 'start' : 'middle'} fontSize={size} fontWeight={500} letterSpacing="-0.045em" wordSpacing="0.1em" fill="#f2f2f3">{points[i]?.label}</text>
        ))}

        {mode === 'line' ? (
          <>
            <path d={`${line}V${y0}H${x(0)}Z`} fill={`url(#${id}a)`} />
            {ticks.slice(1).map((t) => <line key={t} x1={left} x2={w - PAD.r} y1={y(t)} y2={y(t)} stroke="#fff" strokeOpacity={0.06} />)}
            <path d={line} fill="none" stroke="#6a24f0" strokeWidth={7} opacity={0.5} transform="translate(0 4)" filter={`url(#${id}g)`} />
            <path d={line} fill="none" stroke="var(--chart)" strokeWidth={small ? 3 : 4.2} strokeLinejoin="round" strokeLinecap="round" />
          </>
        ) : mode === 'candles' ? (
          // One candle per point, from the figure before it to its own: purple when it rose, hollow when it fell. There
          // are no wicks, because a payment or a count has no high or low inside the day.
          vals.map((c, i) => {
            const o = i ? vals[i - 1] : c - (points[i]?.value ?? 0);
            const cw = Math.max(2, Math.min(18, band * 0.62));
            const up = c > o;
            return <rect key={i} x={x(i) - cw / 2} y={y(Math.min(hi, Math.max(o, c)))} width={cw} height={Math.max(2, Math.abs(y(Math.max(lo, o)) - y(Math.max(lo, c))))} rx={Math.min(3, cw / 3)} fill={up ? 'var(--chart)' : c < o ? '#0c0c0e' : '#6d6d72'} stroke={c < o ? '#d8d8dc' : 'none'} strokeWidth={1.4} opacity={at === null || at === i ? 1 : 0.5} />;
          })
        ) : (
          vals.map((k, i) => {
            const bw = Math.max(1.5, Math.min(26, band * 0.66));
            return k ? <path key={i} d={bar(x(i) - bw / 2, y(k), bw, Math.max(1, y0 - y(k)))} fill="var(--chart)" opacity={at === null || at === i ? 1 : 0.5} /> : null;
          })
        )}
        <path d={`M${left} ${PAD.t}V${y0 + 3}M${left - 3} ${y0}H${w - PAD.r}V${y0 + 4}`} fill="none" stroke="#6f6f73" />
        {at !== null && <line x1={x(at)} x2={x(at)} y1={PAD.t} y2={y0} stroke="#fff" strokeOpacity={0.45} />}
        {mode === 'line' && (
          <>
            <circle cx={x(dot)} cy={y(vals[dot] ?? 0)} r={9} fill="#7a2cff" filter={`url(#${id}d)`} />
            <circle cx={x(dot)} cy={y(vals[dot] ?? 0)} r={6.3} fill="#f1d5fe" />
          </>
        )}
        <rect x={left} y={0} width={iw} height={y0} fill="transparent" onPointerMove={read} onPointerDown={read} onPointerLeave={() => setAt(null)} />
      </svg>
      {at !== null && v !== null && (
        <div className="pop pointer-events-none absolute top-1 z-10 !rounded-2xl px-4 py-2.5 text-[15px]" role="status" style={{ left: Math.min(Math.max(x(at), 110), w - 110), transform: 'translateX(-50%)' }}>
          <div className="text-muted">{points[at].label}</div>
          <div className="whitespace-nowrap font-bold tabular">{plainCount(v, money)} {mode === 'bar' ? `${noun} ${unit}` : (runNoun ?? noun)}</div>
          {mode !== 'bar' && <div className="whitespace-nowrap text-muted tabular">{plainCount(points[at].value, money)} {unit}</div>}
        </div>
      )}
    </div>
  );
}
