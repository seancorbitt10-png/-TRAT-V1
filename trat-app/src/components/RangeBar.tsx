import { useRef, useState, type ReactNode } from 'react';
import { dayKey, dayOf, rangeName, RANGES, type Range, type RangeKey } from '../lib/activity';
import { CalendarIcon } from './glyphs';
import { Month } from './Month';
import { Popover } from './Popover';

/** The time ranges in one rounded bar, with a calendar at the end to pick any two days. The arrow keys move between them. */
export function RangeBar({ value, onChange, className = '' }: { value: Range; onChange: (v: Range) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const cal = useRef<HTMLButtonElement>(null);
  const own = typeof value === 'object';
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = own ? -1 : RANGES.indexOf(value);
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? RANGES.length - 1 : -1;
    if (next < 0 || next >= RANGES.length || next === i) return;
    e.preventDefault();
    onChange(RANGES[next]);
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-range="${RANGES[next]}"]`)?.focus();
  };
  return (
    <div className={`seg !gap-0 ${className}`}>
      <div className="flex flex-1 items-center" role="radiogroup" aria-label="Time range" onKeyDown={onKey}>
        {RANGES.map((o: RangeKey, i) => (
          <button key={o} type="button" role="radio" data-range={o} aria-checked={o === value} tabIndex={o === value || (own && i === 0) ? 0 : -1} className="range" onClick={() => onChange(o)}>{o}</button>
        ))}
      </div>
      <button ref={cal} type="button" className="range" aria-pressed={own} aria-haspopup="dialog" aria-expanded={open} aria-label={own ? `Your own dates: ${rangeName(value)}. Change them` : 'Pick your own dates'} onClick={() => setOpen(!open)}><CalendarIcon size={23} /></button>
      {open && <Popover anchor={cal} label="Pick your own dates" width={352} onClose={() => setOpen(false)}><PickDays value={value} onPick={(r) => { onChange(r); setOpen(false); cal.current?.focus(); }} /></Popover>}
    </div>
  );
}

function PickDays({ value, onPick }: { value: Range; onPick: (r: Range) => void }) {
  const [from, setFrom] = useState(typeof value === 'object' ? value.from : '');
  const [to, setTo] = useState(typeof value === 'object' ? value.to : '');
  const today = dayKey(new Date());
  const press = (k: string) => {
    if (!from || to) { setFrom(k); setTo(''); return; }
    if (k < from) { setTo(from); setFrom(k); } else setTo(k);
  };
  const words: ReactNode = !from ? 'Press the first day.' : !to ? <>From <strong>{rangeName({ from, to: from })}</strong>. Now press the last day.</> : <strong>{rangeName({ from, to })}</strong>;
  return (
    <>
      <Month start={from ? dayOf(from) : new Date()} max={today} onPress={press} mark={(k) => (k === from || k === to ? 'on' : from && to && k > from && k < to ? 'in' : '')} />
      <p className="m-0 mt-3 min-h-[25px]" aria-live="polite">{words}</p>
      <button type="button" className="btn btn-primary mt-3 w-full" disabled={!from} onClick={() => onPick({ from, to: to || from })}>Show these days</button>
    </>
  );
}
