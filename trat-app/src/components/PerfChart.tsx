import { useEffect, useMemo, useRef, useState } from 'react';
import { cumulative, niceTicks, type Pt } from '../lib/activity';

const H = 280;
const PAD = { l: 52, r: 16, t: 16, b: 30 };

export type ChartMode = 'line' | 'candles' | 'bar';
export const plainCount = (v: number, money = false) =>
  (money ? '$' : '') + (Math.abs(v) >= 10_000 ? `${+(v / 1000).toFixed(1)}k` : v.toLocaleString('en-US', { maximumFractionDigits: money && v % 1 ? 2 : 0, minimumFractionDigits: money && v % 1 ? 2 : 0 }));

/** A bar with its top corners rounded and its foot flat on the axis. */
const bar = (x: number, y: number, w: number, h: number) => {
  const r = Math.min(4, w / 2, h);
  return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`;
};

/**
 * The home chart. Line and Candles show the running total over the range, Bar shows each day on its own. It plots only
 * counts of things that happened (src/lib/activity.ts). Hover, touch or the arrow keys read any point.
 */
export function PerfChart({ points, mode, label, noun, money = false, unit = 'that day' }: { points: Pt[]; mode: ChartMode; label: string; noun: string; money?: boolean; unit?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  const [at, setAt] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    setW(el.clientWidth || 800);
    const ro = new ResizeObserver((e) => setW(e[0].contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => setAt(null), [points, mode]);

  const vals = useMemo(() => (mode === 'bar' ? points.map((p) => p.value) : cumulative(points)), [points, mode]);
  const n = vals.length;
  const iw = Math.max(10, w - PAD.l - PAD.r);
  const ih = H - PAD.t - PAD.b;
  const ticks = useMemo(() => niceTicks(Math.min(0, ...vals), Math.max(0, ...vals), 5, true), [vals]);
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const y = (v: number) => PAD.t + ((hi - v) / (hi - lo || 1)) * ih;
  const y0 = y(0);
  const band = iw / n;
  const x = (i: number) => (mode === 'line' ? PAD.l + (n <= 1 ? iw / 2 : (i * iw) / (n - 1)) : PAD.l + (i + 0.5) * band);
  const line = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const labels = Math.min(w < 520 ? 4 : 6, n);
  const xTicks = labels <= 1 ? [0] : Array.from({ length: labels }, (_, k) => Math.round((k * (n - 1)) / (labels - 1)));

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

  return (
    <div ref={wrap} className="relative w-full rounded" style={{ height: H }} role="group" aria-label={`${label}. Use the left and right arrow keys to read each point.`} tabIndex={0} onKeyDown={onKey} onBlur={() => setAt(null)}>
      <svg width={w} height={H} role="img" aria-label={label} className="block">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--line-strong)' : 'var(--line)'} />
            <text x={PAD.l - 10} y={y(t) + 4} textAnchor="end" fontSize={12} fill="var(--muted)" className="tabular">{plainCount(t, money)}</text>
          </g>
        ))}
        {xTicks.map((i) => (
          <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} fontSize={12} fill="var(--muted)">{points[i]?.label}</text>
        ))}
        {at !== null && <line x1={x(at)} x2={x(at)} y1={PAD.t} y2={y0} stroke="var(--line-strong)" />}

        {mode === 'line' ? (
          <>
            <path d={`${line}L${x(n - 1).toFixed(1)} ${y0.toFixed(1)}L${x(0).toFixed(1)} ${y0.toFixed(1)}Z`} fill="var(--chart)" opacity={0.1} />
            <path d={line} fill="none" stroke="var(--chart)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={x(at ?? n - 1)} cy={y(vals[at ?? n - 1] ?? 0)} r={5} fill="var(--chart)" stroke="var(--surface)" strokeWidth={2} />
          </>
        ) : mode === 'candles' ? (
          // One candle per period, from the running total before it to the total after it. There are no wicks because
          // a count has no high or low inside the day.
          vals.map((c, i) => {
            const o = i ? vals[i - 1] : 0;
            const cw = Math.max(2, Math.min(14, band - 2));
            return <rect key={i} x={x(i) - cw / 2} y={y(Math.max(o, c))} width={cw} height={Math.max(2, Math.abs(y(o) - y(c)))} rx={Math.min(2, cw / 3)} fill={c > o ? 'var(--chart)' : 'var(--line-strong)'} opacity={at === null || at === i ? 1 : 0.55} />;
          })
        ) : (
          vals.map((k, i) => {
            const bw = Math.max(1.5, Math.min(24, band - 2));
            return k ? <path key={i} d={bar(x(i) - bw / 2, y(k), bw, Math.max(1, y0 - y(k)))} fill="var(--chart)" opacity={at === null || at === i ? 1 : 0.55} /> : null;
          })
        )}
        <rect x={PAD.l} y={0} width={iw} height={H} fill="transparent" onPointerMove={read} onPointerDown={read} onPointerLeave={() => setAt(null)} />
      </svg>
      {at !== null && v !== null && (
        <div className="panel pointer-events-none absolute top-1 z-10 !rounded-md !border-[var(--line-strong)] px-3 py-2 text-sm" role="status" style={{ left: Math.min(Math.max(x(at), 88), w - 88), transform: 'translateX(-50%)' }}>
          <div className="text-muted">{points[at].label}</div>
          <div className="whitespace-nowrap font-bold tabular">{plainCount(v, money)} {noun}{mode === 'bar' ? ` ${unit}` : ''}</div>
          {mode !== 'bar' && <div className="whitespace-nowrap text-muted tabular">{plainCount(points[at].value, money)} {unit}</div>}
        </div>
      )}
    </div>
  );
}
