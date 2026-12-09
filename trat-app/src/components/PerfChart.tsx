import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { cumulative, niceTicks, type Pt } from '../lib/series';
import { money } from '../lib/businesses';

const H = 300;
const PAD = { l: 58, r: 14, t: 14, b: 28 };

const tickLabel = (v: number) => {
  const a = Math.abs(v);
  const s = a >= 1000 ? `${+(a / 1000).toFixed(1)}k` : `${+a.toFixed(a < 10 ? 1 : 0)}`;
  return (v < 0 ? '-$' : '$') + s;
};

export function PerfChart({ points, mode }: { points: Pt[]; mode: 'line' | 'bar' }) {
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

  const vals = useMemo(() => (mode === 'line' ? cumulative(points) : points.map((p) => p.value)), [points, mode]);
  const n = vals.length;
  const iw = Math.max(10, w - PAD.l - PAD.r);
  const ih = H - PAD.t - PAD.b;

  const ticks = useMemo(() => niceTicks(Math.min(0, ...vals), Math.max(0, ...vals), 5), [vals]);
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const y = (v: number) => PAD.t + ((hi - v) / (hi - lo || 1)) * ih;
  const y0 = y(0);
  const band = iw / n;
  const x = (i: number) => (mode === 'bar' ? PAD.l + (i + 0.5) * band : PAD.l + (n <= 1 ? iw / 2 : (i * iw) / (n - 1)));

  const line = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const area = `${line} L${x(n - 1).toFixed(1)} ${y0.toFixed(1)} L${x(0).toFixed(1)} ${y0.toFixed(1)} Z`;

  const xTickIdx = useMemo(() => {
    const count = Math.min(6, n);
    if (count <= 1) return [0];
    return Array.from({ length: count }, (_, k) => Math.round((k * (n - 1)) / (count - 1)));
  }, [n]);

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const idx = mode === 'bar' ? Math.floor(px / band) : Math.round((px / iw) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, idx)));
  };

  const last = vals[n - 1] ?? 0;
  const hv = hover !== null ? vals[hover] : null;

  return (
    <div ref={wrap} className="relative w-full" style={{ height: H }}>
      <svg width={w} height={H} role="img" aria-label="Net profit over the selected period">
        <defs>
          <clipPath id={`pos${uid}`}><rect x={0} y={0} width={w} height={Math.max(0, y0)} /></clipPath>
          <clipPath id={`neg${uid}`}><rect x={0} y={y0} width={w} height={Math.max(0, H - y0)} /></clipPath>
        </defs>

        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray={t === 0 ? undefined : '3 5'} strokeWidth={t === 0 ? 1.2 : 1} />
            <text x={PAD.l - 10} y={y(t) + 4} textAnchor="end" fontSize={12} fill="var(--faint)">{tickLabel(t)}</text>
          </g>
        ))}
        {xTickIdx.map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} fontSize={12} fill="var(--faint)">{points[i]?.label}</text>
        ))}

        {mode === 'line' ? (
          <>
            {(['pos', 'neg'] as const).map((k) => (
              <g key={k} clipPath={`url(#${k}${uid})`}>
                <path d={area} fill={`var(--${k})`} opacity={0.14} />
                <path d={line} fill="none" stroke={`var(--${k})`} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
              </g>
            ))}
            {n > 0 && (
              <>
                <circle className="pulse" cx={x(n - 1)} cy={y(last)} r={4} fill={last >= 0 ? 'var(--pos)' : 'var(--neg)'} />
                <circle cx={x(n - 1)} cy={y(last)} r={4.5} fill={last >= 0 ? 'var(--pos)' : 'var(--neg)'} stroke="var(--bg)" strokeWidth={1.5} />
              </>
            )}
          </>
        ) : (
          vals.map((v, i) => {
            const bw = Math.max(1.5, band * 0.68);
            const top = Math.min(y(v), y0);
            return <rect key={i} x={x(i) - bw / 2} y={top} width={bw} height={Math.max(1, Math.abs(y(v) - y0))} rx={Math.min(3, bw / 2)} fill={v >= 0 ? 'var(--pos)' : 'var(--neg)'} opacity={hover === i ? 1 : 0.8} />;
          })
        )}

        {hover !== null && hv !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="var(--line-strong)" />
            {mode === 'line' && <circle cx={x(hover)} cy={y(hv)} r={5} fill="var(--fg)" stroke="var(--bg)" strokeWidth={2} />}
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
          <div className="font-bold" style={{ color: hv >= 0 ? 'var(--pos)' : 'var(--neg)' }}>{money(hv, true)}</div>
          {mode === 'line' && <div className="text-faint">{money(points[hover].value, true)} that day</div>}
        </div>
      )}
    </div>
  );
}
