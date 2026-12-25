import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { dayKey } from '../lib/activity';

const WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/** One month as a grid of days. mark lights a day; dot puts a small purple dot under it and says why to a screen reader. */
export function Month({ start, onPress, mark, dot, max }: { start: Date; onPress: (k: string) => void; mark: (k: string) => '' | 'on' | 'in'; dot?: (k: string) => string; max?: string }) {
  const [m, setM] = useState(() => new Date(start.getFullYear(), start.getMonth(), 1));
  const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const today = dayKey(new Date());
  const move = (n: number) => setM(new Date(m.getFullYear(), m.getMonth() + n, 1));
  const nextOff = !!max && dayKey(new Date(m.getFullYear(), m.getMonth() + 1, 1)) > max;
  return (
    <div>
      <div className="flex items-center justify-between">
        <button type="button" className="btn btn-icon btn-quiet -ml-2" aria-label="Month before" onClick={() => move(-1)}><ChevronLeft size={21} aria-hidden /></button>
        <strong className="text-[18px]" aria-live="polite">{m.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</strong>
        <button type="button" className="btn btn-icon btn-quiet -mr-2" aria-label="Month after" disabled={nextOff} onClick={() => move(1)}><ChevronRight size={21} aria-hidden /></button>
      </div>
      <div className="mt-1 grid grid-cols-7 text-center text-sm text-muted" aria-hidden>{WEEK.map((d) => <span key={d} className="py-1">{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-1">
        {Array.from({ length: days }, (_, i) => {
          const d = new Date(m.getFullYear(), m.getMonth(), i + 1);
          const k = dayKey(d);
          const on = mark(k);
          const why = dot?.(k) ?? '';
          return (
            <button
              key={k}
              type="button"
              disabled={!!max && k > max}
              aria-pressed={on === 'on'}
              aria-current={k === today ? 'date' : undefined}
              aria-label={d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) + (why ? `, ${why}` : '')}
              onClick={() => onPress(k)}
              style={i === 0 ? { gridColumnStart: d.getDay() + 1 } : undefined}
              className={`relative h-[42px] cursor-pointer border text-[16px] tabular disabled:cursor-default disabled:opacity-35 ${on === 'on' ? 'rounded-[14px] border-[#8a3ff2] bg-[var(--accent-solid)] font-bold' : on === 'in' ? 'border-transparent bg-[#2a1160]' : `rounded-[14px] bg-transparent enabled:hover:bg-white/10 ${k === today ? 'border-[var(--edge)]' : 'border-transparent'}`} text-fg`}
            >
              {i + 1}
              {why && <span className="absolute bottom-1 left-1/2 size-[5px] -translate-x-1/2 rounded-full bg-[var(--chart)]" aria-hidden />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
