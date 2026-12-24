import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChartCandlestick, ChartLine, ChartNoAxesColumn } from 'lucide-react';
import { useApp } from '../lib/store';
import { useAuth } from '../lib/authctx';
import { useDesk } from '../lib/deskctx';
import { BUSINESSES } from '../lib/businesses';
import { useCopies } from '../lib/copies';
import { getConnect, type ConnectView, type CopyView, type DeskState } from '../lib/deskApi';
import { getLeads, type Lead } from '../lib/leads';
import { PerfChart, plainCount, type ChartMode } from '../components/PerfChart';
import { RangeBar } from '../components/RangeBar';
import { BizCert } from '../components/BizCert';
import { Rosette } from '../components/Rosette';
import { Loading, Notice, PageHead, Panel } from '../components/ui';
import { activityRange, compareLabel, eventsOf, METRICS, RANGES, type Metric, type RangeKey, type StatRow } from '../lib/activity';
import { todos } from '../lib/todo';
import type { Instance } from '../lib/instances';

const MODES: { id: ChartMode; label: string; Icon: typeof ChartLine }[] = [
  { id: 'line', label: 'Line', Icon: ChartLine },
  { id: 'candles', label: 'Candles', Icon: ChartCandlestick },
  { id: 'bar', label: 'Bar', Icon: ChartNoAxesColumn },
];

/** The numbers and the chart: one figure per thing that happened, and the one you press is drawn below. */
function Analytics({ rows, copies }: { rows: StatRow[]; copies: [string, Instance][] }) {
  const [range, setRange] = useState<RangeKey>('1M');
  const [mode, setMode] = useState<ChartMode>('line');
  const [metric, setMetric] = useState<Metric>('emails');
  const [only, setOnly] = useState('');
  const all = useMemo(() => METRICS.map((m) => ({ m, r: activityRange(eventsOf(rows, m.id, m.id === 'booked' ? '' : only), range) })), [rows, range, only]);
  const { m, r } = all.find((x) => x.m.id === metric)!;
  const diff = r.prevTotal === null || !r.any ? null : r.total - r.prevTotal;
  const quiet = all.every((x) => !x.r.any);
  return (
    <section className="pine cert !border-[var(--line)]" aria-labelledby="numbers">
      <div className="relative z-[1] p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="numbers">Your numbers</h2>
          <div className="flex flex-wrap items-center gap-3">
            {copies.length > 1 && (
              <select aria-label="Which business to count" className="field !min-h-[40px] !py-1.5 !text-[15px]" value={only} onChange={(e) => setOnly(e.target.value)}>
                <option value="">All businesses</option>
                {copies.map(([id, i]) => <option key={id} value={id}>{i.name}</option>)}
              </select>
            )}
            <div className="seg" role="group" aria-label="Chart type">
              {MODES.map(({ id, label, Icon }) => <button key={id} aria-pressed={mode === id} aria-label={label} onClick={() => setMode(id)}><Icon size={16} aria-hidden /><span className="hidden sm:inline">{label}</span></button>)}
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 border-y border-line lg:grid-cols-6" role="group" aria-label="What the chart shows">
          {all.map(({ m: x, r: k }) => (
            <button key={x.id} aria-pressed={metric === x.id} onClick={() => setMetric(x.id)} className={`flex cursor-pointer flex-col items-start justify-between gap-2 border-0 border-b-[3px] bg-transparent px-2 py-3 text-left text-fg sm:px-3 ${metric === x.id ? 'border-[var(--accent-solid)]' : 'border-transparent hover:bg-[color-mix(in_srgb,var(--fg)_5%,transparent)]'}`}>
              <span className="text-[13px] font-semibold leading-tight text-muted">{x.label}</span>
              <span className="num text-[clamp(22px,2.6vw,32px)] leading-none">{plainCount(x.money ? Math.round(k.total) : k.total, x.money)}</span>
            </button>
          ))}
        </div>

        <p className="m-0 mt-4 min-h-[22px] text-muted" aria-live="polite">
          {!r.any ? `No ${m.noun} yet.` : diff === null ? `${plainCount(r.total, m.money)} ${m.noun} since the start.` : diff === 0 ? `The same as the period before.` : <><strong className="text-fg tabular">{plainCount(Math.abs(diff), m.money)} {diff > 0 ? 'more' : 'fewer'}</strong> {compareLabel(range)}.</>}
        </p>
        <div className="relative mt-2">
          <PerfChart points={r.points} mode={mode} label={`${m.label}, ${range === 'ALL' ? 'all time' : range}`} noun={m.noun} money={m.money} unit={range === '1D' ? 'that hour' : 'that day'} />
          {quiet && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center px-4">
              <p className="m-0 max-w-[38ch] rounded-lg border border-line bg-surface px-5 py-3 text-center">The chart starts with your first email. It only ever shows what really happened.</p>
            </div>
          )}
        </div>
        <div className="mt-4"><RangeBar options={RANGES} value={range} onChange={setRange} label="Time range" /></div>
        <details className="mt-3 text-sm text-muted">
          <summary className="w-fit cursor-pointer">See these numbers as a table</summary>
          <div className="scroll-thin mt-2 max-h-60 overflow-y-auto">
            <table className="w-full border-collapse text-left tabular">
              <thead><tr><th scope="col" className="py-1 font-semibold">When</th><th scope="col" className="py-1 text-right font-semibold">{m.label}</th></tr></thead>
              <tbody>{r.points.filter((p) => p.value).map((p) => <tr key={p.label} className="border-t border-line"><td className="py-1">{p.label}</td><td className="py-1 text-right">{plainCount(p.value, m.money)}</td></tr>)}</tbody>
            </table>
            {!r.points.some((p) => p.value) && <p className="m-0 py-1">Nothing in this range.</p>}
          </div>
        </details>
      </div>
    </section>
  );
}

/** The same frame for someone who has no business yet: it says what will be here, and shows no figures. */
function NumbersPreview() {
  return (
    <section className="pine cert !border-[var(--line)]" aria-labelledby="numbers">
      <Rosette seed="strat" rings={20} className="absolute -right-24 -top-28 w-[520px] max-w-none sm:-right-10" />
      <div className="relative z-[1] flex min-h-[300px] flex-col justify-end p-6 sm:p-9">
        <h2 id="numbers" className="max-w-[17ch] text-[clamp(28px,4vw,42px)] leading-[1.05]">Your numbers start with your first business</h2>
        <p className="m-0 mt-3 max-w-[54ch] text-[16.5px] text-muted">Emails sent, replies, clients, customers answered and what clients paid you, on one chart. It stays empty until something real happens.</p>
        <div className="mt-6"><Link to="/businesses" className="btn btn-primary btn-lg">Choose a business <ArrowRight size={18} aria-hidden /></Link></div>
      </div>
    </section>
  );
}

function NeedsYou({ desk, connect, leads, failed }: { desk: DeskState | null; connect: ConnectView | null; leads: Lead[]; failed: boolean }) {
  const { state } = useApp();
  const list = todos(state.started, state.work, desk, connect, leads);
  return (
    <Panel title="Needs you" className="h-full">
      {list.length === 0 && !desk ? (failed ? <p className="m-0 text-muted">I couldn't check this just now.</p> : <Loading label="Checking what needs you" />) : list.length === 0 ? (
        <p className="m-0 text-muted">Nothing right now. The AI carries on, and anything that needs you shows up here.</p>
      ) : (
        <ul className="rule m-0 list-none p-0">
          {list.slice(0, 6).map((t, i) => (
            <li key={t.id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
              <span className="min-w-0 flex-1"><span className="block font-bold">{t.title}</span>{t.about && <span className="block text-sm text-muted">{t.about}</span>}</span>
              <Link to={t.to} className={`btn shrink-0 ${i === 0 ? 'btn-primary' : ''}`}>{t.action}</Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** What one business is doing right now, in a few words. */
export function copyStatus(c: CopyView | undefined, desk: DeskState | null, paused: boolean): { text: string; tone: '' | 'tag-pos' | 'tag-you' } {
  if (paused) return { text: 'Paused', tone: '' };
  if (!desk) return { text: 'Not checked', tone: '' };
  if (c?.held) return { text: 'In legal review', tone: '' };
  if (!c || c.missing.length) return { text: c ? `${c.missing.length} setup ${c.missing.length === 1 ? 'step' : 'steps'} left` : 'Not set up', tone: 'tag-you' };
  if (!desk.cold.on) return { text: 'Ready, email not switched on', tone: '' };
  if (!c.autopilot) return { text: 'Ready to start', tone: 'tag-you' };
  if (!c.boxes.some((b) => b.status === 'ready')) return { text: c.boxes.length ? 'Inbox warming up' : 'Waiting for an inbox', tone: '' };
  return { text: 'Finding clients', tone: 'tag-pos' };
}

function MyBusinesses({ copies, desk }: { copies: [string, Instance][]; desk: DeskState | null }) {
  const { state } = useApp();
  return (
    <Panel title="Your businesses" aside={<Link to="/businesses" className="btn">Add another</Link>} className="h-full">
      <ul className="rule m-0 list-none p-0">
        {copies.map(([id, i]) => {
          const c = desk?.copies.find((x) => x.instanceId === id);
          const s = copyStatus(c, desk, state.paused);
          const live = desk?.clients.filter((x) => x.instanceId === id && x.status === 'live').length ?? 0;
          const talking = desk?.queue.filter((q) => q.instance_id === id && q.status === 'queued' && q.step > 0).length ?? 0;
          return (
            <li key={id} className="py-3 first:pt-0 last:pb-0">
              <Link to={`/run/${id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 no-underline">
                <span className="min-w-0 flex-1 basis-52"><span className="block font-bold">{i.name}</span><span className="block text-sm text-muted tabular">{live} {live === 1 ? 'client' : 'clients'}, {talking} {talking === 1 ? 'company' : 'companies'} being followed up</span></span>
                <span className={`tag ${s.tone}`}>{s.text}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export default function Dashboard() {
  const { state } = useApp();
  const auth = useAuth();
  const { desk, stats, state: at, error, reload } = useDesk();
  const copies = useCopies();
  const [connect, setConnect] = useState<ConnectView | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const owns = copies.length > 0;
  useEffect(() => {
    if (!owns || at !== 'ready') return;
    let live = true;
    void auth.token().then(async (t) => {
      const [c, l] = await Promise.all([getConnect(t), getLeads(t)]);
      if (!live) return;
      setConnect(c);
      if ('leads' in l) setLeads(l.leads);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owns, at]);
  const now = new Date();
  const hr = now.getHours();
  const greeting = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const others = BUSINESSES.filter((b) => !copies.some(([, i]) => i.bizId === b.id));

  return (
    <>
      <PageHead title={state.name ? `${greeting}, ${state.name}` : greeting}>
        {now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
      </PageHead>
      {error && <Notice tone="bad" title="Your numbers didn't load">{error} <button className="link font-bold" onClick={() => void reload()}>Try again</button></Notice>}
      {owns && desk?.databaseOld && <Notice tone="warn" title="Some parts are waiting for an update">The site owner still has to update the database. Until then, setup and the chart stay empty. Nothing you saved is lost.</Notice>}

      {!owns ? <NumbersPreview /> : stats === null && at === 'loading' ? <Panel title="Your numbers"><Loading label="Loading your numbers" rows={4} /></Panel> : <Analytics rows={stats ?? []} copies={copies} />}

      {owns ? (
        <div className="grid items-stretch gap-5 lg:grid-cols-2">
          <NeedsYou desk={desk} connect={connect} leads={leads} failed={at !== 'loading'} />
          <MyBusinesses copies={copies} desk={desk} />
        </div>
      ) : (
        <>
          <section aria-labelledby="open" className="mt-3">
            <h2 id="open" className="text-[24px]">Open now</h2>
            <p className="m-0 mt-1 max-w-[62ch] text-muted">Each one is a service that an AI runs for one kind of local company. Look around for free. You pay only for the ones you run.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{others.map((b) => <BizCert key={b.id} b={b} />)}</div>
          </section>
          <p className="m-0 max-w-[70ch] text-muted"><strong className="text-fg">No income promises.</strong> A business still needs clients who decide to pay, and most new businesses earn little or nothing at first.</p>
        </>
      )}
    </>
  );
}
