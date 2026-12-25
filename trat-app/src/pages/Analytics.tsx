import { useMemo, useState } from 'react';
import { useDesk } from '../lib/deskctx';
import { useCopies } from '../lib/copies';
import { activityRange, eventsOf, METRICS, rangeName, usd, versus, type Metric, type Range } from '../lib/activity';
import { PerfChart, plainCount, type ChartMode } from '../components/PerfChart';
import { ChartTypes } from '../components/ChartTypes';
import { RangeBar } from '../components/RangeBar';
import { Loading, Notice, PageHead } from '../components/ui';

/** Everything the server counted: one figure per thing that happened, and the one you press is drawn below. */
export default function Analytics() {
  const { stats, state: at, error, reload } = useDesk();
  const copies = useCopies();
  const rows = stats ?? [];
  const [range, setRange] = useState<Range>('30D');
  const [mode, setMode] = useState<ChartMode>('line');
  const [metric, setMetric] = useState<Metric>('emails');
  const [only, setOnly] = useState('');
  const all = useMemo(() => METRICS.map((m) => ({ m, r: activityRange(eventsOf(rows, m.id, m.id === 'booked' ? '' : only), range) })), [rows, range, only]);
  const { m, r } = all.find((x) => x.m.id === metric)!;
  const show = (v: number) => (m.money ? usd(v) : v.toLocaleString('en-US'));
  const diff = r.prevTotal === null || !r.any ? null : r.total - r.prevTotal;
  const quiet = all.every((x) => !x.r.any);
  const hours = range === '1D' || (typeof range === 'object' && range.from === range.to);
  return (
    <>
      <PageHead title="Analytics">What your businesses did, counted as it happened.</PageHead>
      {error && <Notice tone="bad" title="Your numbers didn't load">{error} <button className="link font-bold" onClick={() => void reload()}>Try again</button></Notice>}
      <section className="panel hero flex flex-col px-4 py-5 lg:px-[36px] lg:py-[28px]" aria-labelledby="numbers">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <h2 id="numbers">Your numbers</h2>
            {copies.length > 1 && (
              <select aria-label="Which business to count" className="field !min-h-[46px] !py-2" value={only} onChange={(e) => setOnly(e.target.value)}>
                <option value="">All businesses</option>
                {copies.map(([id, i]) => <option key={id} value={id}>{i.name}</option>)}
              </select>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-[20px] gap-y-3 max-lg:w-full">
            <ChartTypes value={mode} onChange={setMode} className="max-lg:flex max-lg:w-full" />
            <RangeBar value={range} onChange={setRange} className="max-lg:flex max-lg:w-full" />
          </div>
        </div>
        {stats === null && at === 'loading' ? <div className="mt-6"><Loading label="Loading your numbers" rows={4} /></div> : (
          <>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:gap-4 xl:grid-cols-6" role="group" aria-label="What the chart shows">
              {all.map(({ m: x, r: k }) => (
                <button key={x.id} type="button" aria-pressed={metric === x.id} onClick={() => setMetric(x.id)} className={`card biz-card flex min-h-[104px] cursor-pointer flex-col items-start justify-between gap-2 px-[18px] py-4 text-left ${metric === x.id ? 'is-on' : ''}`}>
                  <span className="text-[16.5px] font-medium leading-tight tracking-[-0.025em]">{x.label}</span>
                  <span className="num text-[clamp(25px,2vw,32px)] leading-none">{plainCount(x.money ? Math.round(k.total) : k.total, x.money)}</span>
                </button>
              ))}
            </div>
            <p className="m-0 mt-6 min-h-[26px] text-[17.5px]" aria-live="polite">
              {!r.any ? `No ${m.noun} yet.` : diff === null ? `${show(r.total)} ${m.noun} since the start.` : diff === 0 ? `The same as before, ${versus(range).replace('vs. ', 'against ')}.` : <><strong className={diff > 0 ? 'text-purple-text' : ''}>{show(Math.abs(diff))} {diff > 0 ? 'more' : 'fewer'}</strong> {versus(range)}</>}
            </p>
            <div className="relative mt-3 h-[320px]">
              <PerfChart points={r.points} mode={mode} label={`${m.label}, ${rangeName(range)}`} noun={m.noun} money={m.money} unit={hours ? 'in that hour' : 'that day'} />
              {quiet && (
                <div className="pointer-events-none absolute inset-0 grid place-items-center px-4 pb-10">
                  <p className="pop m-0 max-w-[40ch] px-6 py-4 text-center">The chart starts with your first email. It only ever shows what really happened.</p>
                </div>
              )}
            </div>
            <details className="mt-3 text-muted">
              <summary className="w-fit cursor-pointer py-1">See these numbers as a table</summary>
              <div className="scroll-thin mt-2 max-h-72 overflow-y-auto pr-3">
                <table className="w-full border-collapse text-left tabular">
                  <thead><tr><th scope="col" className="py-1.5 font-semibold">When</th><th scope="col" className="py-1.5 text-right font-semibold">{m.label}</th></tr></thead>
                  <tbody>{r.points.filter((p) => p.value).map((p) => <tr key={p.label} className="border-t border-line"><td className="py-1.5">{p.label}</td><td className="py-1.5 text-right">{show(p.value)}</td></tr>)}</tbody>
                </table>
                {!r.points.some((p) => p.value) && <p className="m-0 py-1">Nothing in this range.</p>}
              </div>
            </details>
          </>
        )}
      </section>
    </>
  );
}
