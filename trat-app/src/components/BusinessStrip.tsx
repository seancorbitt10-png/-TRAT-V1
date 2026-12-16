import { useEffect, useId, useMemo, useRef } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import type { Business } from '../types';
import { getRange, cumulative } from '../lib/series';
import { money } from '../lib/businesses';
import { iconFor } from './icons';

/** How fast the ticker moves, in pixels per second. */
const SPEED = 45;
const CARD_W = 280;
const GAP = 16;

function Spark({ id }: { id: string }) {
  const uid = useId().replace(/:/g, '');
  const pts = useMemo(() => cumulative(getRange([id], '30D').points), [id]);
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const w = 72, h = 34;
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * w).toFixed(1)} ${(h - 2 - ((v - min) / (max - min || 1)) * (h - 6)).toFixed(1)}`).join(' ');
  return (
    <svg width={w} height={h} aria-hidden className="shrink-0 self-end">
      <defs>
        <linearGradient id={`sp${uid}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--gold)" stopOpacity={0.45} />
          <stop offset="1" stopColor="var(--gold)" stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`${d} L${w} ${h} L0 ${h}Z`} fill={`url(#sp${uid})`} />
      <path d={d} fill="none" stroke="var(--gold)" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Card({ b, on, hidden, onSelect }: { b: Business; on: boolean; hidden: boolean; onSelect: (id: string | null) => void }) {
  const r = useMemo(() => getRange([b.id], '30D'), [b.id]);
  const up = r.total >= 0;
  const Icon = iconFor(b.icon);
  return (
    <button
      aria-pressed={on}
      aria-label={`Show ${b.name} on the chart`}
      aria-hidden={hidden || undefined}
      tabIndex={hidden ? -1 : undefined}
      onClick={() => onSelect(on ? null : b.id)}
      className="tile biz-card flex shrink-0 items-start gap-3 p-4 text-left"
      style={{ width: CARD_W }}
    >
      <Icon size={30} aria-hidden className={`mt-0.5 shrink-0 ${on ? 'text-gold' : ''}`} strokeWidth={1.6} />
      <div className="min-w-0 flex-1">
        <div className="line-clamp-2 text-[15px] font-semibold leading-tight">{b.name}</div>
        <div className="mt-0.5 tabular-nums">{money(r.total, true)}</div>
        <div className="flex items-center gap-1 text-xs font-medium tabular-nums" style={{ color: up ? 'var(--pos)' : 'var(--neg)' }}>
          {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
          {r.pct === null ? 'New' : `${r.pct >= 0 ? '+' : ''}${r.pct.toFixed(1)}%`}
        </div>
      </div>
      <Spark id={b.id} />
    </button>
  );
}

/**
 * Your businesses, flowing right to left without stopping (like a stock ticker).
 * Two identical halves slide by -50% and loop seamlessly. Each half repeats the list until it is wider
 * than any screen, so even one business keeps flowing. Clicking a card charts that business alone.
 */
export function BusinessStrip({ items, selected, onSelect }: { items: Business[]; selected: string | null; onSelect: (id: string | null) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const copies = Math.max(1, Math.ceil(2200 / Math.max(1, items.length * (CARD_W + GAP))));
  const half = useMemo(() => Array.from({ length: copies }, () => items).flat(), [items, copies]);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const set = () => {
      const w = (el.firstElementChild as HTMLElement | null)?.getBoundingClientRect().width ?? 0;
      if (w) el.style.setProperty('--marquee-dur', `${w / SPEED}s`);
    };
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, [half.length]);

  if (!items.length) return null;
  return (
    <div className="marquee -mx-6 sm:-mx-8" aria-label="Your businesses. Select one to chart it on its own.">
      <div ref={track} className="marquee-track">
        {[0, 1].map((h) => (
          <div key={h} className="marquee-set" aria-hidden={h === 1 || undefined}>
            {half.map((b, i) => (
              <Card key={`${b.id}-${i}`} b={b} on={selected === b.id} hidden={h === 1 || i >= items.length} onSelect={onSelect} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
