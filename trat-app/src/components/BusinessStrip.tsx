import { useEffect, useMemo, useRef } from 'react';
import { ChevronLeft, ChevronRight, TrendingDown, TrendingUp } from 'lucide-react';
import type { Business } from '../types';
import { getRange, cumulative } from '../lib/series';
import { money } from '../lib/businesses';
import { iconFor } from './icons';

function Spark({ id, up }: { id: string; up: boolean }) {
  const pts = useMemo(() => cumulative(getRange([id], '30D').points), [id]);
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${(i / (pts.length - 1)) * 84} ${30 - ((v - min) / (max - min || 1)) * 28}`).join(' ');
  return (
    <svg width={84} height={32} aria-hidden>
      <path d={d} fill="none" stroke={up ? 'var(--pos)' : 'var(--neg)'} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function BusinessStrip({ items, selected, onSelect }: { items: Business[]; selected: string | null; onSelect: (id: string | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  const loop = items.length > 3;

  // Slow drift to the left, looping. Pauses on hover/focus and is off for reduced motion.
  useEffect(() => {
    const el = ref.current;
    if (!el || !loop || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (!paused.current) {
        el.scrollLeft += dt * 0.022;
        const half = el.scrollWidth / 2;
        if (el.scrollLeft >= half) el.scrollLeft -= half;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [loop, items.length]);

  const nudge = (dir: number) => ref.current?.scrollBy({ left: dir * 300, behavior: 'smooth' });
  const list = loop ? [...items, ...items] : items;

  return (
    <div className="flex items-center gap-2">
      <button className="btn !px-0 !size-9 !h-9 shrink-0" aria-label="Scroll businesses left" onClick={() => nudge(-1)}><ChevronLeft size={18} /></button>
      <div
        ref={ref}
        className="no-scrollbar flex flex-1 gap-3 overflow-x-auto"
        onPointerEnter={() => (paused.current = true)}
        onPointerLeave={() => (paused.current = false)}
        onFocus={() => (paused.current = true)}
        onBlur={() => (paused.current = false)}
      >
        {list.map((b, i) => {
          const r = getRange([b.id], '30D');
          const up = r.total >= 0;
          const Icon = iconFor(b.icon);
          const on = selected === b.id;
          return (
            <button
              key={`${b.id}-${i}`}
              aria-pressed={on}
              aria-label={`Show ${b.name}`}
              onClick={() => onSelect(on ? null : b.id)}
              className="tile flex min-w-[230px] shrink-0 items-center gap-3 p-3 text-left transition-colors hover:bg-[var(--panel-hover)]"
              style={on ? { borderColor: 'var(--line-strong)', background: 'var(--fill-strong)' } : undefined}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Icon size={18} aria-hidden />
                  <span className="truncate font-bold">{b.name}</span>
                </div>
                <div className="mt-1 font-semibold tabular-nums">{money(r.total, true)}</div>
                <div className="flex items-center gap-1 text-xs font-semibold tabular-nums" style={{ color: up ? 'var(--pos)' : 'var(--neg)' }}>
                  {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                  {r.pct === null ? 'New' : `${r.pct >= 0 ? '+' : ''}${r.pct.toFixed(1)}%`}
                </div>
              </div>
              <Spark id={b.id} up={up} />
            </button>
          );
        })}
      </div>
      <button className="btn !px-0 !size-9 !h-9 shrink-0" aria-label="Scroll businesses right" onClick={() => nudge(1)}><ChevronRight size={18} /></button>
    </div>
  );
}
