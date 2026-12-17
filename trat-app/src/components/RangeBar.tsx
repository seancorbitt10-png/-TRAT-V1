import { useLayoutEffect, useRef, useState } from 'react';

/**
 * A stock-app style time-range bar: the ranges sit in one row under the chart and a gold thumb slides to the
 * one you pick. Arrow keys move between ranges, like a slider.
 */
export function RangeBar<T extends string>({ options, value, onChange, label }: { options: readonly T[]; value: T; onChange: (v: T) => void; label: string }) {
  const row = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const place = () => {
      const btn = el.querySelector<HTMLButtonElement>(`[data-range="${value}"]`);
      if (btn) setThumb({ left: btn.offsetLeft, width: btn.offsetWidth });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value, options.length]);

  const onKey = (e: React.KeyboardEvent) => {
    const i = options.indexOf(value);
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : -1;
    if (next < 0 || next >= options.length || next === i) return;
    e.preventDefault();
    onChange(options[next]);
    row.current?.querySelector<HTMLButtonElement>(`[data-range="${options[next]}"]`)?.focus();
  };

  return (
    <div ref={row} className="range-bar" role="radiogroup" aria-label={label} onKeyDown={onKey}>
      <span className="range-thumb" aria-hidden style={thumb ? { transform: `translateX(${thumb.left}px)`, width: thumb.width } : { opacity: 0 }} />
      {options.map((o) => (
        <button key={o} type="button" role="radio" data-range={o} aria-checked={o === value} tabIndex={o === value ? 0 : -1} className="range-opt" onClick={() => onChange(o)}>
          {o}
        </button>
      ))}
    </div>
  );
}
