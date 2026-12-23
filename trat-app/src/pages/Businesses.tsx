import { Link } from 'react-router-dom';
import { CircleCheck, Clock } from 'lucide-react';
import { useApp } from '../lib/store';
import { BUSINESSES, range } from '../lib/businesses';
import type { Business } from '../types';
import { PlanBadge, StatusBadges } from '../components/Badges';
import { iconFor } from '../components/icons';
import catalog from '../data/catalog.json';
import { DESK_PROFILES } from '../lib/desk';
import { BUSINESS_FEE, BUSINESS_FEE_IS_PLACEHOLDER } from '../lib/pricing';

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
      <SuiteParts bizId={b.id} />
      {DESK_PROFILES[b.id]?.needsLawyer && <p className="m-0 text-xs font-semibold" style={{ color: 'var(--plan-pro)' }}>Waiting on legal review before it can be bought</p>}
      <dl className="m-0 mt-auto grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4">
        <div><dt className="text-xs text-faint">$TRAT fee per copy</dt><dd className="m-0 font-bold tabular-nums">${BUSINESS_FEE}/month{BUSINESS_FEE_IS_PLACEHOLDER ? '*' : ''}</dd></div>
        <div><dt className="text-xs text-faint">Other costs to start</dt><dd className="m-0 font-bold tabular-nums">{range(b.setupCost)}</dd></div>
      </dl>
    </Link>
  );
}

type Part = { id: string; name: string; state: string; what: string };
const SUITES = catalog.suites as Record<string, { name: string; parts: Part[] }>;

/** What a business is made of: the parts that run today and the ones still planned. */
export function SuiteParts({ bizId, detailed = false }: { bizId: string; detailed?: boolean }) {
  const suite = SUITES[bizId];
  if (!suite) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label={`What is in the ${suite.name}`}>
      {suite.parts.map((p) => (
        <li key={p.id} className="flex items-start gap-2 text-sm">
          {p.state === 'live'
            ? <CircleCheck size={16} className="mt-0.5 shrink-0 text-gold" aria-hidden />
            : <Clock size={16} className="mt-0.5 shrink-0 text-muted" aria-hidden />}
          <span>
            <span className="font-semibold">{p.name}</span>{' '}
            <span className="text-muted">{p.state === 'live' ? '(running now)' : '(planned, not built yet)'}</span>
            {detailed && <span className="block text-muted">{p.what}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The AI-run businesses: the one people can start, then the ones that open after a paying customer. */
export default function Businesses() {
  const { state } = useApp();
  return (
    <div className="flex flex-col gap-4">
      <header className="glass px-7 py-6 sm:px-9">
        <h1 className="text-[clamp(28px,3.6vw,44px)] leading-none">AI-run businesses</h1>
        <p className="mt-3 max-w-[64ch] text-muted">Each business here is an AI desk you sell to one kind of local company. Once you set it up, the AI finds prospects, sends your approved emails, answers replies and runs each client's desk. You own it: you create the accounts, handle billing and approve what goes out in your name. Browsing is free; you pay per business you run, and you can run as many as you like, including more than one of the same in different areas.</p>
        <p className="mt-2 text-sm text-muted">{Object.keys(state.started).length} running.{BUSINESS_FEE_IS_PLACEHOLDER ? ' * Placeholder price, not final.' : ''} No business here promises income.</p>
      </header>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]">
        {BUSINESSES.map((b) => <Card key={b.id} b={b} />)}
      </div>

      <section aria-labelledby="soon" className="mt-2">
        <h2 id="soon" className="px-2 text-xl">Coming soon</h2>
        <p className="mt-1 px-2 text-sm text-muted">These run on the same AI and tools. They can't be started yet. {catalog.openRule}</p>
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
