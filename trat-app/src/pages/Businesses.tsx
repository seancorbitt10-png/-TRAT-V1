import { Link } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { useApp } from '../lib/store';
import { BUSINESSES, range } from '../lib/businesses';
import { MAX_BUSINESSES } from '../lib/instances';
import type { Business } from '../types';
import { PlanBadge, StatusBadges } from '../components/Badges';
import { iconFor } from '../components/icons';
import catalog from '../data/catalog.json';

function Card({ b }: { b: Business }) {
  const Icon = iconFor(b.icon);
  return (
    <Link
      to={`/businesses/${b.id}`}
      className="glass group flex flex-col gap-4 p-6 no-underline transition-transform hover:-translate-y-0.5"
      style={{ color: 'var(--fg)', borderRadius: 26, ['--tint' as string]: `var(--plan-${b.plan})` }}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-12 place-items-center rounded-2xl" style={{ background: `color-mix(in srgb, var(--plan-${b.plan}) 20%, transparent)`, color: `var(--plan-${b.plan})` }}>
          <Icon size={24} aria-hidden />
        </span>
        <PlanBadge plan={b.plan} />
      </div>
      <div>
        <p className="m-0 text-xs font-semibold uppercase tracking-wide text-faint">{b.category}</p>
        <h3 className="text-2xl">{b.name}</h3>
        <p className="mt-1 text-muted">{b.tagline}</p>
      </div>
      <StatusBadges b={b} />
      <dl className="m-0 mt-auto grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4">
        <div><dt className="text-xs text-faint">Cost to start</dt><dd className="m-0 font-bold tabular-nums">{range(b.setupCost)}</dd></div>
        <div><dt className="text-xs text-faint">Running cost per month</dt><dd className="m-0 font-bold tabular-nums">{range(b.monthlyRunCost)}</dd></div>
      </dl>
    </Link>
  );
}

/** The live module(s) people can start, then the industries that may come next. */
export default function Businesses() {
  const { state } = useApp();
  return (
    <div className="flex flex-col gap-4">
      <header className="glass px-7 py-6 sm:px-9">
        <h1 className="text-[clamp(28px,3.6vw,44px)] leading-none">Businesses</h1>
        <p className="mt-3 max-w-[64ch] text-muted">One business is open today: missed-call recovery for home-service shops. Each comes with a blueprint: what you do, what $TRAT does, and what it costs. Costs are estimates, not promises.</p>
        <p className="mt-2 text-sm font-semibold">{Object.keys(state.started).length} of {MAX_BUSINESSES} businesses in use</p>
      </header>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]">
        {BUSINESSES.map((b) => <Card key={b.id} b={b} />)}
      </div>

      <section aria-labelledby="soon" className="mt-2">
        <h2 id="soon" className="px-2 text-xl">Coming soon</h2>
        <p className="mt-1 px-2 text-sm text-muted">Other industries $TRAT may open next, on the same tools. They can't be started yet.</p>
        <ul className="m-0 mt-3 grid list-none gap-3 p-0 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]">
          {catalog.comingSoon.map((c) => {
            const Icon = iconFor(c.icon);
            return (
              <li key={c.id} className="glass flex flex-col gap-2 p-5 opacity-80" aria-label={`${c.name}, coming soon`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="grid size-10 place-items-center rounded-2xl bg-[var(--fill)] text-muted"><Icon size={20} aria-hidden /></span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted"><Clock size={12} aria-hidden /> Coming soon</span>
                </div>
                <p className="m-0 text-xs font-semibold uppercase tracking-wide text-faint">{c.industry}</p>
                <h3 className="text-lg">{c.name}</h3>
                <p className="m-0 text-sm text-muted">{c.tagline}</p>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
