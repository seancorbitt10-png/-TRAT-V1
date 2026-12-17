import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { cumulative, niceTicks, type Pt } from '../lib/activity';

const H = 300;
const PAD = { l: 58, r: 14, t: 14, b: 28 };

const count = (v: number) => (Math.abs(v) >= 1000 ? `${+(v / 1000).toFixed(1)}k` : `${Math.round(v)}`);

export type ChartMode = 'line' | 'candles' | 'bar';

/** Catmull-Rom to cubic Bezier, so the line reads as a smooth curve like the design. */
function smoothPath(p: [number, number][]) {
  if (!p.length) return '';
  let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] ?? p2;
    d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

/** The dashboard chart. Shows whole-number counts of real activity; see src/lib/activity.ts for where they come from. */
export function PerfChart({ points, mode, label, noun }: { points: Pt[]; mode: ChartMode; label: string; noun: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  const [hover, setHover] = useState<number | null>(null);
  const uid = useId().replace(/:/g, '');

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    setW(el.clientWidth || 800);
    const ro = new ResizeObserver((e) => setW(e[0].contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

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

  const line = smoothPath(vals.map((v, i) => [x(i), y(v)]));
  const area = `${line} L${x(n - 1).toFixed(1)} ${y0.toFixed(1)} L${x(0).toFixed(1)} ${y0.toFixed(1)} Z`;

  const xTickIdx = useMemo(() => {
    const count = Math.min(6, n);
    if (count <= 1) return [0];
    return Array.from({ length: count }, (_, k) => Math.round((k * (n - 1)) / (count - 1)));
  }, [n]);

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const idx = mode === 'line' ? Math.round((px / iw) * (n - 1)) : Math.floor(px / band);
    setHover(Math.max(0, Math.min(n - 1, idx)));
  };

  const last = vals[n - 1] ?? 0;
  const hv = hover !== null ? vals[hover] : null;

  return (
    <div ref={wrap} className="relative w-full" style={{ height: H }}>
      <svg width={w} height={H} role="img" aria-label={label}>
        <defs>
          <clipPath id={`pos${uid}`}><rect x={0} y={0} width={w} height={Math.max(0, y0)} /></clipPath>
          <clipPath id={`neg${uid}`}><rect x={0} y={y0} width={w} height={Math.max(0, H - y0)} /></clipPath>
          <linearGradient id={`area${uid}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--gold)" stopOpacity={0.42} />
            <stop offset="0.75" stopColor="var(--gold-2)" stopOpacity={0.05} />
            <stop offset="1" stopColor="var(--gold-2)" stopOpacity={0} />
          </linearGradient>
          <linearGradient id={`bar${uid}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--gold)" />
            <stop offset="1" stopColor="var(--gold-2)" stopOpacity={0.3} />
          </linearGradient>
          <filter id={`glow${uid}`} x="-5%" y="-20%" width="110%" height="140%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray={t === 0 ? undefined : '3 5'} strokeWidth={t === 0 ? 1.2 : 1} />
            <text x={PAD.l - 10} y={y(t) + 4} textAnchor="end" fontSize={12} fill="var(--faint)">{count(t)}</text>
          </g>
        ))}
        {xTickIdx.map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} fontSize={12} fill="var(--faint)">{points[i]?.label}</text>
        ))}

        {mode === 'line' ? (
          <>
            {/* above zero: gold line with a glow and a fading gold area; below zero stays red */}
            <g clipPath={`url(#pos${uid})`}>
              <path d={area} fill={`url(#area${uid})`} />
              <path d={line} fill="none" stroke="var(--chart)" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" filter={`url(#glow${uid})`} />
            </g>
            <g clipPath={`url(#neg${uid})`}>
              <path d={area} fill="var(--neg)" opacity={0.14} />
              <path d={line} fill="none" stroke="var(--neg)" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
            </g>
            {n > 0 && (
              <>
                <circle className="pulse" cx={x(n - 1)} cy={y(last)} r={4} fill={last >= 0 ? 'var(--gold)' : 'var(--neg)'} />
                <circle cx={x(n - 1)} cy={y(last)} r={5} fill={last >= 0 ? '#fff6e2' : 'var(--neg)'} stroke="var(--bg)" strokeWidth={1.5} />
              </>
            )}
          </>
        ) : mode === 'candles' ? (
          // One candle per period: opens at the running total before it and closes after it. No intraday wicks,
          // because the data has none.
          vals.map((c, i) => {
            const o = i ? vals[i - 1] : 0;
            const upC = c >= o;
            const cw = Math.max(2, band * 0.58);
            const top = y(Math.max(o, c));
            return (
              <rect key={i} x={x(i) - cw / 2} y={top} width={cw} height={Math.max(1.5, Math.abs(y(o) - y(c)))} rx={Math.min(2, cw / 3)}
                fill={upC ? 'var(--gold)' : 'transparent'} stroke={upC ? 'var(--gold)' : 'var(--gold-dim)'} strokeWidth={1.2} opacity={hover === i ? 1 : 0.85} />
            );
          })
        ) : (
          vals.map((v, i) => {
            const bw = Math.max(1.5, band * 0.68);
            const top = Math.min(y(v), y0);
            return <rect key={i} x={x(i) - bw / 2} y={top} width={bw} height={Math.max(1, Math.abs(y(v) - y0))} rx={Math.min(3, bw / 2)} fill={v >= 0 ? `url(#bar${uid})` : 'var(--neg)'} opacity={hover === i ? 1 : 0.8} />;
          })
        )}

        {hover !== null && hv !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="var(--line-strong)" strokeDasharray="3 4" />
            {mode === 'line' && <circle cx={x(hover)} cy={y(hv)} r={5.5} fill="var(--gold)" stroke="var(--bg)" strokeWidth={2.5} />}
          </g>
        )}
        <rect x={PAD.l} y={PAD.t} width={iw} height={ih} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
      </svg>

      {hover !== null && hv !== null && (
        <div
          className="pointer-events-none absolute z-10 rounded-xl border border-line px-3 py-2 text-xs"
          style={{ left: Math.min(Math.max(x(hover), 80), w - 80), top: 6, transform: 'translateX(-50%)', background: 'var(--panel-hover)', backdropFilter: 'blur(10px)' }}
        >
          <div className="text-faint">{points[hover].label}</div>
          <div className="font-semibold text-[15px]" style={{ color: hv >= 0 ? 'var(--gold)' : 'var(--neg)' }}>{count(hv)} {mode === 'bar' ? noun + ' that day' : noun}</div>
          {mode !== 'bar' && <div className="text-faint">{count(points[hover].value)} that day</div>}
        </div>
      )}
    </div>
  );
}
