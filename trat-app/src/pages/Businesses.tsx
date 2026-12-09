import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, Search, Sparkles } from 'lucide-react';
import { useApp } from '../lib/store';
import { BUSINESSES, range } from '../lib/businesses';
import { fitScore } from '../lib/recommend';
import { PLAN_LABEL, PLAN_ORDER, planRank, type Business, type PlanId } from '../types';
import { PlanBadge, StatusBadges } from '../components/Badges';
import { iconFor } from '../components/icons';

type Sort = 'recommended' | 'cost-asc' | 'cost-desc' | 'plan-desc' | 'plan-asc' | 'time-asc';
const SORTS: { id: Sort; label: string }[] = [
  { id: 'recommended', label: 'Recommended for you' },
  { id: 'cost-asc', label: 'Cost: low to high' },
  { id: 'cost-desc', label: 'Cost: high to low' },
  { id: 'plan-desc', label: 'Plan: highest to lowest' },
  { id: 'plan-asc', label: 'Plan: lowest to highest' },
  { id: 'time-asc', label: 'Setup time: shortest first' },
];
const startCost = (b: Business) => (b.setupCost.min + b.setupCost.max) / 2;

function Card({ b, recommended, locked }: { b: Business; recommended: boolean; locked: boolean }) {
  const Icon = iconFor(b.icon);
  return (
    <Link
      to={`/businesses/${b.id}`}
      className="glass group flex flex-col gap-4 p-5 no-underline transition-transform hover:-translate-y-0.5"
      style={{
        color: 'var(--fg)',
        borderRadius: 26,
        ['--tint' as string]: `var(--plan-${b.plan})`,
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-12 place-items-center rounded-2xl" style={{ background: `color-mix(in srgb, var(--plan-${b.plan}) 20%, transparent)`, color: `var(--plan-${b.plan})` }}>
          <Icon size={24} aria-hidden />
        </span>
        <div className="flex flex-col items-end gap-1.5">
          <PlanBadge plan={b.plan} />
          {recommended && <span className="inline-flex items-center gap-1 text-xs font-bold text-fg"><Sparkles size={13} aria-hidden /> Recommended</span>}
          {locked && <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted"><Lock size={12} aria-hidden /> Needs {PLAN_LABEL[b.plan]}</span>}
        </div>
      </div>
      <div>
        <h3 className="text-xl">{b.name}</h3>
        <p className="mt-1 line-clamp-2 text-muted">{b.tagline}</p>
      </div>
      <StatusBadges b={b} />
      <dl className="m-0 mt-auto grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4">
        <div><dt className="text-xs text-faint">Cost to start</dt><dd className="m-0 font-bold tabular-nums">{range(b.setupCost)}</dd></div>
        <div><dt className="text-xs text-faint">Running cost per month</dt><dd className="m-0 font-bold tabular-nums">{range(b.monthlyRunCost)}</dd></div>
        <div><dt className="text-xs text-faint">Setup time</dt><dd className="m-0 font-bold">About {b.setupHours} hrs</dd></div>
      </dl>
      {b.placeholder && <p className="m-0 text-xs text-faint">Placeholder. The blueprint is added once this business is tested.</p>}
    </Link>
  );
}

export default function Businesses() {
  const { state } = useApp();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('recommended');
  const [plans, setPlans] = useState<PlanId[]>([]);
  const [status, setStatus] = useState<'all' | Business['status']>('all');

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const fit = (b: Business) => fitScore(b, state);
    let out = BUSINESSES.filter(
      (b) =>
        (!plans.length || plans.includes(b.plan)) &&
        (status === 'all' || b.status === status) &&
        (!needle || `${b.name} ${b.tagline} ${b.category}`.toLowerCase().includes(needle)),
    );
    const by: Record<Sort, (a: Business, b: Business) => number> = {
      recommended: (a, b) => fit(b) - fit(a),
      'cost-asc': (a, b) => startCost(a) - startCost(b),
      'cost-desc': (a, b) => startCost(b) - startCost(a),
      'plan-desc': (a, b) => planRank(b.plan) - planRank(a.plan),
      'plan-asc': (a, b) => planRank(a.plan) - planRank(b.plan),
      'time-asc': (a, b) => a.setupHours - b.setupHours,
    };
    out = [...out].sort(by[sort]);
    return out;
  }, [q, sort, plans, status, state.skill, state.budget, state.plan]);

  const top = useMemo(() => new Set(list.slice(0, 3).map((b) => b.id)), [list]);
  const toggle = (p: PlanId) => setPlans((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  return (
    <div className="flex flex-col gap-4">
      <header className="glass px-7 py-6 sm:px-9">
        <h1 className="text-[clamp(28px,3.6vw,44px)] leading-none">Businesses</h1>
        <p className="mt-3 max-w-[64ch] text-muted">Each business comes with a blueprint: what you'll do, what $TRAT does, and what it costs. Estimates are not promises, and most new businesses earn little at first.</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <label className="relative">
            <span className="sr-only">Search businesses</span>
            <Search size={16} className="pointer-events-none absolute left-3.5 top-3 text-faint" aria-hidden />
            <input className="field !pl-10 w-[230px]" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <label>
            <span className="sr-only">Sort by</span>
            <select className="field" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">Status</span>
            <select className="field" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              <option value="all">Any status</option>
              <option value="setup-tested">Setup-tested</option>
              <option value="in-testing">In testing</option>
              <option value="planned">Planned</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by plan">
            {PLAN_ORDER.map((p) => (
              <button key={p} className="chip" aria-pressed={plans.includes(p)} onClick={() => toggle(p)}>
                <span className="size-2 rounded-full" style={{ background: `var(--plan-${p})` }} /> {PLAN_LABEL[p]}
              </button>
            ))}
          </div>
        </div>
      </header>

      {list.length === 0 ? (
        <div className="glass p-8 text-center text-muted">No businesses match. <button className="underline" onClick={() => { setQ(''); setPlans([]); setStatus('all'); }}>Clear filters</button></div>
      ) : (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]">
          {list.map((b) => (
            <Card key={b.id} b={b} recommended={sort === 'recommended' && top.has(b.id)} locked={planRank(b.plan) > planRank(state.plan)} />
          ))}
        </div>
      )}
    </div>
  );
}
