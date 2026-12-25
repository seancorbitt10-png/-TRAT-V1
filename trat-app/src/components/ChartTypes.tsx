import type { ChartMode } from './PerfChart';
import { BarIcon, CandlesIcon, LineIcon } from './glyphs';

const MODES: { id: ChartMode; label: string; Icon: typeof LineIcon; size: number }[] = [
  { id: 'line', label: 'Line', Icon: LineIcon, size: 23 },
  { id: 'candles', label: 'Candles', Icon: CandlesIcon, size: 19 },
  { id: 'bar', label: 'Bar', Icon: BarIcon, size: 19 },
];
/** Line, Candles or Bar, in one rounded bar. */
export function ChartTypes({ value, onChange, className = '' }: { value: ChartMode; onChange: (m: ChartMode) => void; className?: string }) {
  return (
    <div className={`seg types ${className}`} role="group" aria-label="Chart type">
      {MODES.map(({ id, label, Icon, size }) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}><Icon size={size} /> {label}</button>)}
    </div>
  );
}
