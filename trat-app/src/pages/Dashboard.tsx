import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ChartCandlestick, ChartLine, ChartNoAxesColumn, Inbox, Store, TrendingDown, TrendingUp } from 'lucide-react';
import { RunsSummary } from '../components/RunsSummary';
import { useApp } from '../lib/store';
import { useAuth } from '../lib/authctx';
import { getBusiness } from '../lib/businesses';
import { PlanBadge } from '../components/Badges';
import { getPlaybook } from '../lib/playbook';
import { emptyWork, progress } from '../lib/work';
import { cleanShops, stageCounts, STAGE_LABEL, STAGES } from '../lib/shops';
import { getLeads } from '../lib/leads';
import { DESK_PROFILES } from '../lib/desk';
import { PerfChart, type ChartMode } from '../components/PerfChart';
import { RangeBar } from '../components/RangeBar';
import { activityRange, compareLabel, METRICS, RANGES, type Metric, type RangeKey } from '../lib/activity';
import type { Shop } from '../lib/shops';

function useMyShops(): Shop[] {
  const { state } = useApp();
  return useMemo(() => Object.entries(state.started).filter(([, i]) => i.bizId in DESK_PROFILES).flatMap(([id]) => cleanShops(state.work[id]?.shops)), [state.started, state.work]);
}

/**
 * The chart, in the old format (big number, change, Line / Candles / Bar), counting real activity from the shop
 * list. With nothing to count yet it says so instead of drawing made-up numbers.
 */
function Activity() {
  const shops = useMyShops();
  const [range, setRange] = useState<RangeKey>('1M');
  const [mode, setMode] = useState<ChartMode>('line');
  const [metric, setMetric] = useState<Metric>('added');
  const m = METRICS.find((x) => x.id === metric)!;
  const data = useMemo(() => activityRange(shops, metric, range), [shops, metric, range]);
  const diff = data.prevTotal === null ? null : data.total - data.prevTotal;
  return (
    <section className="glass p-6 sm:p-8" aria-labelledby="activity">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="activity" className="text-3xl">Activity</h2>
          <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="What to count">
            {METRICS.map((x) => (
              <button key={x.id} className="chip" aria-pressed={metric === x.id} onClick={() => setMetric(x.id)}>{x.label}</button>
            ))}
          </div>
        </div>
        <div className="tile flex p-1" role="group" aria-label="Chart type">
          <button className="chip" aria-pressed={mode === 'line'} onClick={() => setMode('line')}><ChartLine size={15} /> Line</button>
          <button className="chip" aria-pressed={mode === 'candles'} onClick={() => setMode('candles')}><ChartCandlestick size={15} /> Candles</button>
          <button className="chip" aria-pressed={mode === 'bar'} onClick={() => setMode('bar')}><ChartNoAxesColumn size={15} /> Bar</button>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-end gap-x-5 gap-y-1">
        <div className="text-[clamp(36px,5vw,58px)] font-extrabold leading-none tracking-[-0.04em] tabular-nums">{data.total}</div>
        <div className="pb-1 text-sm font-semibold tabular-nums">
          <span className="text-muted">{m.noun}</span>
          {diff !== null && data.any && (
            <span className="ml-3" style={{ color: diff >= 0 ? 'var(--pos)' : 'var(--neg)' }}>
              {diff >= 0 ? <TrendingUp className="mr-1 inline" size={15} aria-hidden /> : <TrendingDown className="mr-1 inline" size={15} aria-hidden />}
              {diff >= 0 ? '+' : ''}{diff} <span className="font-normal text-muted">{compareLabel(range)}</span>
            </span>
          )}
        </div>
      </div>

      <div className="relative mt-4">
        <PerfChart points={data.points} mode={mode} label={`${m.label}, ${range}`} noun={m.noun} />
        {!data.any && (
          <div className="absolute inset-0 grid place-items-center">
            <p className="tile m-0 max-w-[40ch] px-5 py-3 text-center text-sm text-muted">
              Nothing to show yet. The chart fills in as you add prospects and move them along.{' '}
              <Link to="/prospects" className="underline">Open prospects</Link>
            </p>
          </div>
        )}
      </div>
      <div className="mt-4"><RangeBar options={RANGES} value={range} onChange={setRange} label="Time range" /></div>
      <p className="mt-2 text-xs text-faint">Counted from your own prospect lists. This chart shows activity, not money.</p>
    </section>
  );
}

function SetupPhase() {
  const { state } = useApp();
  const ids = Object.keys(state.started);
  if (ids.length === 0) {
    return (
      <section className="glass p-8 text-center">
        <h2 className="text-3xl">Launch your first AI-run business</h2>
        <p className="mx-auto mt-3 max-w-[56ch] text-muted">
          Six are open. Each is an AI desk you sell to one kind of local business: it answers their leads within minutes and follows up until the customer books or says no. You set it up and own it; the AI finds prospects, writes your emails and runs each client's desk.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link to="/businesses" className="btn btn-primary">See the businesses</Link>
        </div>
      </section>
    );
  }
  return (
    <section className="glass p-6 sm:p-8">
      <h2 className="text-2xl">Your plan</h2>
      <ul className="mt-4 flex list-none flex-col gap-3 p-0">
        {ids.map((id) => {
          const inst = state.started[id];
          const b = getBusiness(inst.bizId);
          if (!b) return null;
          const tasks = getPlaybook(inst.bizId)?.tasks ?? [];
          const { done, pct } = progress(tasks, state.work[id] ?? emptyWork());
          return (
            <li key={id} className="tile flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2"><span className="font-bold">{inst.name}</span><PlanBadge plan={b.plan} /></div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--fill-strong)]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${inst.name} plan progress`}>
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

/** Real counts only: shops by stage from the person's own list, and leads passed to them. No made-up numbers. */
function Pipeline() {
  const { state } = useApp();
  const auth = useAuth();
  const [leads, setLeads] = useState<number | null>(null);
  const shops = useMyShops();
  useEffect(() => {
    if (!auth.enabled || !auth.session) return;
    let live = true;
    void auth.token().then(getLeads).then((r) => live && setLeads('leads' in r ? r.leads.filter((l) => l.status === 'assigned' || l.status === 'new').length : null));
    return () => { live = false; };
  }, [auth.enabled, auth.session]);
  if (!Object.values(state.started).some((i) => i.bizId in DESK_PROFILES)) return null;
  const c = stageCounts(shops);
  return (
    <section className="glass p-6 sm:p-8" aria-labelledby="pipeline">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="pipeline" className="flex items-center gap-2 text-2xl"><Store size={22} aria-hidden /> Your prospects</h2>
        <div className="flex gap-2">
          <Link to="/prospects" className="btn">Open prospects</Link>
          <Link to="/clients" className="btn"><Inbox size={16} aria-hidden /> Clients</Link>
        </div>
      </div>
      <dl className="m-0 mt-5 grid grid-cols-3 gap-3 sm:grid-cols-6">
        {STAGES.map((s) => (
          <div key={s} className="tile p-3">
            <dt className="text-xs text-muted">{STAGE_LABEL[s]}</dt>
            <dd className="m-0 text-2xl font-extrabold tabular-nums">{c[s]}</dd>
          </div>
        ))}
      </dl>
      {shops.length === 0 && <p className="m-0 mt-4 text-sm text-muted">No prospects yet. Ask your agent to help you build your first list.</p>}
    </section>
  );
}

export default function Dashboard() {
  const { state } = useApp();
  const now = new Date();
  const hr = now.getHours();
  const greeting = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  return (
    <div className="flex flex-col gap-4">
      <header className="glass flex flex-wrap items-center justify-between gap-4 px-7 py-6 sm:px-9">
        <h1 className="text-[clamp(30px,4.2vw,54px)] leading-none">
          {greeting}, <span className="gold-text">{state.name}.</span>
        </h1>
        <div className="btn !h-12 pointer-events-none !px-5 !font-normal text-[15px]"><CalendarDays size={20} aria-hidden />{now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</div>
      </header>
      <RunsSummary />
      {/* Charts are for businesses you run; before that, the dashboard only points to the catalog. */}
      {Object.values(state.started).some((i) => i.bizId in DESK_PROFILES) && <Activity />}
      <Pipeline />
      <SetupPhase />
    </div>
  );
}
