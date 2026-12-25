import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useApp } from '../lib/store';
import { useDesk } from '../lib/deskctx';
import { BUSINESSES, getBusiness } from '../lib/businesses';
import { useCopies } from '../lib/copies';
import { pickInstance, type Instance } from '../lib/instances';
import { businessFee } from '../lib/pricing';
import { DESK_PROFILES } from '../lib/desk';
import { change, eventsOf, moneyRange, rangeName, signed, usd, versus, type Range, type StatRow } from '../lib/activity';
import { PerfChart, Spark, type ChartMode } from '../components/PerfChart';
import { ChartTypes } from '../components/ChartTypes';
import { RangeBar } from '../components/RangeBar';
import { cardName } from '../components/BizCert';
import { iconFor } from '../components/icons';
import { Triangle } from '../components/glyphs';
import { useTodos } from '../components/Inbox';
import { Notice, PageHead } from '../components/ui';

/** The change against the period before: purple and up, or white and down. Plain words when there is nothing to compare with. */
function Change({ total, prev, small = false, full = false }: { total: number; prev: number | null; small?: boolean; full?: boolean }) {
  const c = change(total, prev);
  if (!c || (!total && !prev)) return <span className="text-muted">{total ? '' : small ? 'Nothing yet' : 'Nothing paid in this time'}</span>;
  const words = c.pct === null ? (small ? 'New' : `+${usd(c.diff)}`) : `${signed(c.diff, `${Math.abs(c.pct).toFixed(small ? 1 : 2)}%`)}${full ? ` (${signed(c.diff, usd(Math.abs(c.diff)))})` : ''}`;
  return (
    <span className={`inline-flex items-center ${small ? 'gap-[9px]' : 'gap-[9px]'} ${c.diff < 0 ? 'text-fg' : 'text-purple-text'}`}>
      {c.diff !== 0 && <Triangle size={small ? 15 : 18} down={c.diff < 0} className={c.diff < 0 ? '' : 'text-purple'} />}<span className="whitespace-nowrap font-[650]">{words}</span>
    </span>
  );
}

const Skeleton = () => <span className="skeleton block size-full" role="status"><span className="sr-only">Loading your numbers</span></span>;

/** What clients paid, on one chart, for every business together or for the card that is pressed. */
function Performance({ rows, loading, copies }: { rows: StatRow[]; loading: boolean; copies: [string, Instance][] }) {
  const { state, active, setActive } = useApp();
  const list = useTodos();
  const [range, setRange] = useState<Range>('30D');
  const [mode, setMode] = useState<ChartMode>('line');
  const [only, setOnly] = useState('');
  const shown = copies.some(([id]) => id === only) ? only : '';
  const now = useMemo(() => new Date(), [rows, range]);
  const r = useMemo(() => moneyRange(eventsOf(rows, 'paid', shown), range, now), [rows, shown, range, now]);
  const cards = useMemo(() => copies.map(([id, i]) => ({ id, i, r: moneyRange(eventsOf(rows, 'paid', id), range, now) })), [rows, copies, range, now]);
  const on = pickInstance(state.started, active);
  const row = useRef<HTMLDivElement>(null);
  const name = shown ? state.started[shown]?.name : 'All Businesses (Combined)';
  const hours = range === '1D' || (typeof range === 'object' && range.from === range.to);
  const next = list[0];

  // Pressing a card shows that business alone, and points the message bar at its agent. Pressing it again shows them all.
  const press = (id: string) => {
    setActive(id);
    setOnly(shown === id ? '' : id);
  };
  const step = (n: number) => {
    const el = row.current;
    if (!el) return;
    if (!copies.length) { el.scrollBy({ left: n * el.clientWidth * 0.8, behavior: 'smooth' }); return; }
    const at = copies.findIndex(([id]) => id === (shown || on));
    const to = shown ? (at + n + copies.length) % copies.length : Math.max(0, at);
    const id = copies[to][0];
    setActive(id);
    setOnly(id);
    el.querySelector(`[data-card="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  };
  // The business the message bar talks to is always in view.
  useEffect(() => {
    const el = row.current;
    const c = el?.querySelector<HTMLElement>(`[data-card="${on}"]`);
    if (el && c && c.offsetLeft + c.offsetWidth > el.scrollLeft + el.clientWidth) el.scrollLeft = c.offsetLeft + c.offsetWidth - el.clientWidth;
  }, [on]);

  return (
    <section className="panel hero flex min-h-[540px] flex-1 flex-col px-4 pb-5 pt-5 lg:pb-[29px] lg:pl-[34px] lg:pr-[30px] lg:pt-[21px]" aria-labelledby="perf">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h2 id="perf">Overall Performance</h2>
          <p className="m-0 mt-[5px] flex flex-wrap items-center gap-x-4 text-[17px] leading-[24px] tracking-[-0.03em] lg:text-[18px]">{name}{shown && <Link to={`/run/${shown}`} className="link">Open it</Link>}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-[20px] gap-y-3 max-lg:w-full lg:-mr-[13px] 2xl:-mr-[16px] lg:mt-[5px]">
          <ChartTypes value={mode} onChange={setMode} className="max-lg:flex max-lg:w-full" />
          <RangeBar value={range} onChange={setRange} className="max-lg:flex max-lg:w-full" />
        </div>
      </div>
      <p className="m-0 -ml-[2px] mt-[8px] text-[clamp(42px,3.28vw,54.8px)] font-[730] leading-[60px] tracking-[-0.004em]" aria-label={loading ? undefined : `${usd(r.total)} paid to you in ${rangeName(range)}`}>{loading ? <span className="skeleton block h-[58px] w-[240px]" /> : usd(r.total)}</p>
      <p className="m-0 mt-[4px] flex min-h-[27px] flex-wrap items-center gap-x-[26px] text-[17px] leading-[24px] tracking-[-0.016em] lg:text-[21.6px]" aria-live="polite">
        {!loading && (r.any ? <><Change total={r.total} prev={r.prevTotal} full />{(r.total > 0 || !!r.prevTotal) && <span className="tracking-[-0.036em] lg:text-[20px]">{versus(range)}</span>}</> : <span className="text-muted">No client has paid yet</span>)}
      </p>

      <div className="relative mt-[9px] min-h-[205px] flex-1">
        <div className="absolute inset-0">{loading ? <Skeleton /> : (
          <PerfChart points={r.points} run={r.run} mode={mode} money label={`Paid to you, ${rangeName(range)}`} noun="paid to you" unit={hours ? 'in that hour' : 'that day'} runNoun={range === 'YTD' || range === 'All' ? 'so far' : typeof range === 'object' ? 'in that many days' : `in the ${rangeName(range).replace('the last ', '')} before`} />
        )}</div>
        {!loading && !r.any && (
          <div className="absolute inset-x-0 bottom-[50px] top-3 grid place-items-center pl-[70px] max-sm:pl-[52px]">
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5 rounded-2xl bg-[#030303] px-4 py-2 text-center">
              <p className="m-0 max-w-[44ch] font-[550] max-sm:text-[15px]">This chart only ever shows what your clients really paid you.</p>
              {!copies.length ? <Link to="/businesses" className="btn btn-primary">Choose a business</Link> : next && <Link to={next.to} className="btn btn-primary">{next.title}</Link>}
            </div>
          </div>
        )}
      </div>

      <div className="relative mt-[5px] flex items-center gap-1 lg:gap-0 lg:pl-[33px] lg:pr-[20px]">
        <Arrow side="left" label={copies.length ? 'Business before' : 'Scroll back'} onClick={() => step(-1)} />
        <div ref={row} className="scroll-none -my-3 grid min-w-0 flex-1 auto-cols-[218px] lg:auto-cols-[max(205px,calc((100%-48px)/4))] 2xl:auto-cols-[calc((100%-64px)/5)] grid-flow-col gap-4 overflow-x-auto px-px py-3" role="group" aria-label={copies.length ? 'Your businesses' : 'Businesses you can start'}>
          {cards.map(({ id, i, r: k }) => {
            const b = getBusiness(i.bizId);
            const Icon = iconFor(b?.icon ?? '');
            return (
              <button key={id} data-card={id} type="button" aria-pressed={shown === id} aria-label={`${i.name}, ${usd(k.total)} paid to you in ${rangeName(range)}. ${shown === id ? 'Show every business' : 'Show only this one'}`} onClick={() => press(id)} className={`card biz-card relative flex h-[112px] cursor-pointer items-start gap-[15px] overflow-hidden p-0 pl-[18px] pt-[14px] text-left ${id === on ? 'is-on' : ''}`}>
                <Icon size={35} strokeWidth={1.85} aria-hidden className="mt-px flex-none" />
                <span className="min-w-0 flex-1 pr-3">
                  <span className="block truncate text-[20.4px] font-[640] leading-[25px] tracking-[-0.035em]">{cardName(b, i.name)}</span>
                  <span className="mt-[9px] block text-[18.7px] font-[460] leading-[24px] tracking-[-0.036em]">{usd(k.total)}</span>
                  <span className="-ml-[4px] mt-[3px] block text-[16.4px] leading-[24px] tracking-[-0.045em]"><Change total={k.total} prev={k.prevTotal} small /></span>
                </span>
                {k.total > 0 && <Spark values={k.run} className="absolute bottom-[8px] right-[8px] h-[50px] w-[72px]" />}
              </button>
            );
          })}
          {copies.length > 0 && copies.length < 5 && (
            <Link to="/businesses" className="card biz-card flex h-[112px] items-center justify-center gap-3 !border-dashed !shadow-none text-[18px] font-semibold tracking-[-0.03em] no-underline"><Plus size={24} aria-hidden /> Add a business</Link>
          )}
          {!copies.length && BUSINESSES.map((b) => {
            const Icon = iconFor(b.icon);
            return (
              <Link key={b.id} to={`/businesses/${b.id}`} className="card biz-card flex h-[112px] items-start gap-[15px] pl-[18px] pt-[14px] no-underline">
                <Icon size={35} strokeWidth={1.85} aria-hidden className="mt-px flex-none" />
                <span className="min-w-0 flex-1 pr-1.5">
                  <span className="block truncate text-[20.4px] font-[640] leading-[25px] tracking-[-0.035em]">{cardName(b)}</span>
                  <span className="mt-[9px] block text-[18.7px] font-[460] leading-[24px] tracking-[-0.036em]">${businessFee(b.id)} a month</span>
                  <span className="mt-[3px] block whitespace-nowrap text-[16.6px] font-[650] leading-[24px] tracking-[-0.045em] text-purple-text">{DESK_PROFILES[b.id]?.needsLawyer ? 'In legal review' : 'See how it works'}</span>
                </span>
              </Link>
            );
          })}
        </div>
        <Arrow side="right" label={copies.length ? 'Next business' : 'Scroll on'} onClick={() => step(1)} />
      </div>
    </section>
  );
}

function Arrow({ side, label, onClick }: { side: 'left' | 'right'; label: string; onClick: () => void }) {
  const I = side === 'left' ? ChevronLeft : ChevronRight;
  return <button type="button" className={`hidden h-[60px] w-[22px] flex-none lg:grid cursor-pointer place-items-center rounded-lg border-0 bg-transparent p-0 text-fg hover:text-purple-text ${side === 'left' ? 'lg:absolute lg:left-[-18px] lg:top-[26px]' : 'lg:absolute lg:right-[-7px] lg:top-[26px]'}`} aria-label={label} onClick={onClick}><I size={42} strokeWidth={2.4} className="flex-none" aria-hidden /></button>;
}

export default function Dashboard() {
  const { state } = useApp();
  const { desk, stats, state: at, error, reload } = useDesk();
  const copies = useCopies();
  const owns = copies.length > 0;
  const hr = new Date().getHours();
  const greeting = hr < 12 ? 'Good Morning' : hr < 18 ? 'Good Afternoon' : 'Good Evening';
  const first = state.name.trim().split(/\s+/)[0];

  return (
    <>
      <PageHead title={first ? <>{greeting}, <span className="text-purple">{first}.</span></> : <>{greeting}<span className="text-purple">.</span> <Link to="/settings" className="link whitespace-nowrap align-middle !text-[17px] !font-semibold !tracking-normal">Add your name</Link></>} />
      {error && <Notice tone="bad" title="Your numbers didn't load">{error} <button className="link font-bold" onClick={() => void reload()}>Try again</button></Notice>}
      {owns && desk?.databaseOld && <Notice tone="warn" title="Some parts are waiting for an update">The site owner still has to update the database. Until then, setup and the chart stay empty. Nothing you saved is lost.</Notice>}
      <Performance rows={stats ?? []} loading={owns && stats === null && at === 'loading'} copies={copies} />
    </>
  );
}
