/** The time ranges of a stock app, in one row under the chart. The left and right arrow keys move between them. */
export function RangeBar<T extends string>({ options, value, onChange, label }: { options: readonly T[]; value: T; onChange: (v: T) => void; label: string }) {
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = options.indexOf(value);
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : -1;
    if (next < 0 || next >= options.length || next === i) return;
    e.preventDefault();
    onChange(options[next]);
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-range="${options[next]}"]`)?.focus();
  };
  return (
    <div className="seg flex w-full" role="radiogroup" aria-label={label} onKeyDown={onKey}>
      {options.map((o) => (
        <button key={o} type="button" role="radio" data-range={o} aria-checked={o === value} tabIndex={o === value ? 0 : -1} className="tabular" onClick={() => onChange(o)}>{o}</button>
      ))}
    </div>
  );
}
