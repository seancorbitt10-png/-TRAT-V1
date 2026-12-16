import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ChartCandlestick, ChartLine, ChartNoAxesColumn, TrendingDown, TrendingUp, X } from 'lucide-react';
import { RunsSummary } from '../components/RunsSummary';
import { useApp } from '../lib/store';
import { BUSINESSES, getBusiness, money } from '../lib/businesses';
import { DEMO_IDS, RANGES, getRange, type RangeKey } from '../lib/series';
import { PerfChart, type ChartMode } from '../components/PerfChart';
import { BusinessStrip } from '../components/BusinessStrip';
import { PlanBadge } from '../components/Badges';
import { getPlaybook } from '../lib/playbook';
import { progress } from '../lib/work';

const compareLabel = (r: RangeKey) => (r === '1D' ? 'vs yesterday' : r === 'All' ? '' : r === 'YTD' ? 'vs the same stretch before' : `vs previous ${r.replace('D', '')} days`);

function SetupPhase() {
  const { state } = useApp();
  const ids = Object.keys(state.started);
  if (ids.length === 0) {
    return (
      <section className="glass p-8 text-center">
        <h2 className="text-3xl">Start your first business</h2>
        <p className="mx-auto mt-3 max-w-[52ch] text-muted">
          Nothing is running yet. Pick a business and your agent works through setup with you. No results yet: connected platforms will show real numbers here.
        </p>
        <Link to="/businesses" className="btn btn-primary mt-6">Browse businesses</Link>
      </section>
    );
  }
  return (
    <section className="glass p-6 sm:p-8">
      <h2 className="text-3xl">Setup in progress</h2>
      <p className="mt-2 max-w-[60ch] text-muted">No results yet. Connected platforms will show real numbers here once a business is live. Until then, keep working through your plan.</p>
      <ul className="mt-6 flex list-none flex-col gap-3 p-0">
        {ids.map((id) => {
          const inst = state.started[id];
          const b = getBusiness(inst.bizId);
          if (!b) return null;
          const tasks = getPlaybook(inst.bizId)?.tasks ?? [];
          const { done, pct } = progress(tasks, state.work[id] ?? { done: [], thread: [], artifacts: [], answers: {} });
          return (
            <li key={id} className="tile flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2"><span className="font-bold">{inst.name}</span><PlanBadge plan={b.plan} /></div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--fill-strong)]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${inst.name} setup progress`}>
                  <div className="h-full rounded-full bg-[var(--accent-solid)]" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-1 text-xs text-muted">{tasks.length ? `${done} of ${tasks.length} steps done` : 'Not available yet'}</div>
              </div>
              <Link to={`/run/${id}`} className="btn">Open</Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function Dashboard() {
  const { state } = useApp();
  const [range, setRange] = useState<RangeKey>('30D');
  const [mode, setMode] = useState<ChartMode>('line');
  const [sel, setSel] = useState<string | null>(null);

  const now = new Date();
  const hr = now.getHours();
  const greeting = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';

  // Only blueprints that are live in the catalog. Parked ones must not feed the demo chart either.
  const demoIds = useMemo(() => DEMO_IDS.filter((id) => getBusiness(id)), []);
  const owned = useMemo(() => demoIds.map((id) => getBusiness(id)).filter(Boolean) as typeof BUSINESSES, [demoIds]);
  const active = sel ? [sel] : demoIds;
  const data = useMemo(() => getRange(active, range), [active.join('|'), range]);
  const selected = sel ? getBusiness(sel) : null;
  const up = data.total >= 0;

  return (
    <div className="flex flex-col gap-4">
      <header className="glass flex flex-wrap items-center justify-between gap-4 px-7 py-6 sm:px-9">
        <h1 className="text-[clamp(30px,4.2vw,54px)] leading-none">
          {greeting}, <span className="gold-text">{state.name}.</span>
        </h1>
        <div className="flex items-center gap-3">
          <div className="btn !h-12 pointer-events-none !px-5 !font-normal text-[15px]"><CalendarDays size={20} aria-hidden />{now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</div>
        </div>
      </header>

      <RunsSummary />

      {!state.demo ? (
        <SetupPhase />
      ) : (
        <section className="glass p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="flex flex-wrap items-center gap-3 text-3xl">
                {selected ? selected.name : 'Overall performance'}
                {selected && (
                  <button className="btn !h-8 !gap-1.5 !px-3 !text-[13px] !font-medium" onClick={() => setSel(null)} aria-label="Back to all businesses">All businesses <X size={14} aria-hidden /></button>
                )}
              </h2>
              <p className="mt-1 text-muted">
                {selected ? (
                  <>
                    Just this business · <Link to={`/businesses/${selected.id}`} className="underline">View blueprint</Link>
                  </>
                ) : (
                  'All businesses (combined)'
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="tile flex p-1" role="group" aria-label="Chart type">
                <button className="chip" aria-pressed={mode === 'line'} onClick={() => setMode('line')}><ChartLine size={15} /> Line</button>
                <button className="chip" aria-pressed={mode === 'candles'} onClick={() => setMode('candles')}><ChartCandlestick size={15} /> Candles</button>
                <button className="chip" aria-pressed={mode === 'bar'} onClick={() => setMode('bar')}><ChartNoAxesColumn size={15} /> Bar</button>
              </div>
              <div className="tile flex p-1" role="group" aria-label="Time range">
                {RANGES.map((r) => (
                  <button key={r} className="chip" aria-pressed={range === r} onClick={() => setRange(r)}>{r}</button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-end gap-x-5 gap-y-1">
            <div className="text-[clamp(36px,5vw,58px)] font-extrabold leading-none tracking-[-0.04em] tabular-nums">{money(data.total, true)}</div>
            <div className="pb-1 text-sm font-semibold tabular-nums" style={{ color: up ? 'var(--pos)' : 'var(--neg)' }}>
              {up ? <TrendingUp className="mr-1 inline" size={15} /> : <TrendingDown className="mr-1 inline" size={15} />}
              {data.pct === null ? '' : `${data.pct >= 0 ? '+' : ''}${data.pct.toFixed(1)}% `}
              <span className="font-normal text-muted">{compareLabel(range)}</span>
            </div>
            <span className="mb-1 rounded-full border border-line px-3 py-0.5 text-xs font-semibold text-muted">Demo data</span>
          </div>

          <div className="mt-4"><PerfChart points={data.points} mode={mode} /></div>
          <p className="mt-1 text-xs text-faint">Net = revenue minus running costs. Your plan fee isn't included. These numbers are made up for the demo and aren't typical results.</p>

          <div className="mt-4"><BusinessStrip items={owned} selected={sel} onSelect={setSel} /></div>
        </section>
      )}
    </div>
  );
}
