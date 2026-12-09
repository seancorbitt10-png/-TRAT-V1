import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Bot, ChevronDown, CircleCheck, ExternalLink, Lock, TriangleAlert, User } from 'lucide-react';
import { useApp } from '../lib/store';
import { getBusiness, range } from '../lib/businesses';
import { PLAN_LABEL, planRank, type Step } from '../types';
import { runView } from '../lib/run';
import { RunPanel } from '../components/RunPanel';
import { PlanBadge, StatusBadges } from '../components/Badges';
import { iconFor } from '../components/icons';
import { WhatItTakes } from '../components/WhatItTakes';
import { Access, Approvals, Evidence, Milestones, Rules, WorkAndSelling } from '../components/BlueprintExtras';

const AUTO_LABEL = { api: 'Automated', partial: 'Partly automated', manual: 'You do this' } as const;

type StepStatus = 'none' | 'done' | 'current' | 'upcoming';

function StepRow({ step, index, status }: { step: Step; index: number; status: StepStatus }) {
  const [open, setOpen] = useState(false);
  const done = status === 'done';
  return (
    <li className="tile overflow-hidden" style={status === 'current' ? { borderColor: 'color-mix(in srgb, var(--pos) 55%, var(--line))' } : undefined}>
      <div className="flex items-center gap-3 p-4">
        {done ? (
          <CircleCheck size={24} className="shrink-0 text-pos" aria-label="Done" />
        ) : (
          <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${status === 'current' ? 'bg-[var(--pos)] text-black' : 'bg-[var(--fill-strong)]'}`}>{index + 1}</span>
        )}
        <button className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className={`min-w-0 flex-1 font-bold ${done ? 'text-muted line-through' : ''}`}>{step.title}</span>
          {status === 'current' && <span className="rounded-full bg-[var(--pos)] px-2.5 py-0.5 text-xs font-bold text-black">{step.who === 'you' ? 'Your turn' : 'Agent working'}</span>}
          <span className="hidden items-center gap-1.5 rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold text-muted sm:inline-flex">
            {step.who === 'you' ? <User size={12} aria-hidden /> : <Bot size={12} aria-hidden />}
            {step.who === 'you' ? 'You' : '$TRAT'} · {step.minutes} min
          </span>
          <ChevronDown size={18} className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      </div>
      {open && (
        <div className="border-t border-line px-5 pb-5 pt-4">
          <p className="m-0 mb-2 text-xs font-semibold text-faint">{AUTO_LABEL[step.automation]}{step.who === 'you' ? '' : ' · $TRAT handles this step'}</p>
          <ol className="m-0 flex list-decimal flex-col gap-1.5 pl-5">
            {step.instructions.map((t, i) => <li key={i}>{t}</li>)}
          </ol>
          {step.link && (
            <a className="btn mt-4" href={step.link.url} target="_blank" rel="noreferrer noopener">{step.link.label} <ExternalLink size={14} aria-hidden /></a>
          )}
          <p className="m-0 mt-4"><span className="font-bold">Done when:</span> <span className="text-muted">{step.doneWhen}</span></p>
          {step.note && <p className="m-0 mt-2 text-sm text-muted">{step.note}</p>}
        </div>
      )}
    </li>
  );
}

export default function BusinessDetail() {
  const { id = '' } = useParams();
  const b = getBusiness(id);
  const { state, start, stop } = useApp();
  const [niche, setNiche] = useState(b?.niches?.[0]?.name ?? '');
  const [focus, setFocus] = useState('');

  if (!b) {
    return (
      <div className="glass p-8">
        <h1 className="text-3xl">Business not found</h1>
        <p className="mt-2 text-muted">This business doesn't exist or was removed.</p>
        <Link to="/businesses" className="btn mt-5">Back to businesses</Link>
      </div>
    );
  }

  const Icon = iconFor(b.icon);
  const run = state.started[b.id];
  const locked = planRank(b.plan) > planRank(state.plan);
  const done = run?.done ?? [];
  const pct = b.steps.length ? Math.round((done.length / b.steps.length) * 100) : 0;
  const minutesLeft = b.steps.filter((s) => s.who === 'you' && !done.includes(s.id)).reduce((n, s) => n + s.minutes, 0);
  const niches = b.niches ? [...b.niches].sort((a, c) => c.score - a.score) : [];
  const chosen = run?.niche ?? niche;
  const view = run ? runView(b.steps, run, state.paused) : null;

  return (
    <div className="flex flex-col gap-4">
      <Link to="/businesses" className="inline-flex w-fit items-center gap-2 font-semibold text-muted no-underline hover:text-fg"><ArrowLeft size={16} aria-hidden /> Businesses</Link>

      <header
        className="glass p-7 sm:p-9"
        style={{ ['--tint' as string]: `var(--plan-${b.plan})` }}
      >
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="flex min-w-0 gap-5">
            <span className="grid size-16 shrink-0 place-items-center rounded-3xl" style={{ background: `color-mix(in srgb, var(--plan-${b.plan}) 22%, transparent)`, color: `var(--plan-${b.plan})` }}><Icon size={32} aria-hidden /></span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3"><h1 className="text-[clamp(28px,3.4vw,42px)] leading-tight">{b.name}</h1><PlanBadge plan={b.plan} /></div>
              <p className="mt-2 max-w-[62ch] text-muted">{b.tagline}</p>
              <div className="mt-3"><StatusBadges b={b} /></div>
              {b.testedIn.length > 0 && <p className="mt-2 text-sm text-muted">Tested in: {b.testedIn.join(', ')}</p>}
            </div>
          </div>
          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            {run ? (
              <>
                <span className="font-semibold">Started {new Date(run.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                <button key="remove" className="btn" onClick={() => stop(b.id)}>Remove from my businesses</button>
              </>
            ) : locked ? (
              <>
                <span className="inline-flex items-center gap-2 font-semibold"><Lock size={15} aria-hidden /> Requires the {PLAN_LABEL[b.plan]} plan</span>
                <Link to="/settings" className="btn">Change plan in Settings</Link>
              </>
            ) : (
              <>
                {b.startQuestion && !b.placeholder && (
                  <label className="block sm:w-[300px]">
                    <span className="mb-1 block text-sm font-semibold">{b.startQuestion.label}</span>
                    <input className="field w-full" value={focus} maxLength={120} placeholder={b.startQuestion.placeholder} onChange={(e) => setFocus(e.target.value)} />
                  </label>
                )}
                <button key="start" className="btn btn-primary" disabled={b.placeholder} onClick={() => start(b.id, (b.startQuestion ? focus : chosen) || undefined)}>{b.placeholder ? 'Not available yet' : 'Start this business'}</button>
              </>
            )}
          </div>
        </div>

        <dl className="m-0 mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ['Cost to start', range(b.setupCost)],
            ['Running cost per month', range(b.monthlyRunCost)],
            ['Setup time', `About ${b.setupHours} hrs`],
            ['Your time per week', `About ${range(b.userHoursPerWeek)} hrs`],
          ].map(([k, v]) => (
            <div key={k} className="tile p-4"><dt className="text-xs text-faint">{k}</dt><dd className="m-0 mt-1 text-xl font-extrabold tabular-nums">{v}</dd></div>
          ))}
        </dl>
      </header>

      {run && !b.placeholder && <RunPanel b={b} run={run} />}
      {run?.niche && <p className="m-0 px-2 text-sm text-muted">Serving: {run.niche}</p>}

      <section className="glass flex gap-4 !rounded-[22px] p-5" style={{ borderColor: 'color-mix(in srgb, var(--plan-pro) 45%, var(--line))' }}>
        <TriangleAlert className="mt-0.5 shrink-0" size={20} style={{ color: 'var(--plan-pro)' }} aria-hidden />
        <p className="m-0"><span className="font-bold">No guarantees.</span> Nothing here predicts what you will earn. Most new businesses earn little or nothing at first. $TRAT sets things up and handles busywork. It can't create customers.</p>
      </section>

      {b.placeholder ? (
        <section className="glass p-7">
          <h2 className="text-2xl">Blueprint not written yet</h2>
          <p className="mt-2 max-w-[64ch] text-muted">This business is an idea. We'll write its step-by-step blueprint after it's been tested, and it will appear here automatically.</p>
        </section>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="glass p-7">
              <h2 className="text-xl">What you sell</h2>
              <p className="mt-2 text-muted">{b.whatYouSell}</p>
              <h2 className="mt-6 text-xl">What your customer gets</h2>
              <p className="mt-2 text-muted">{b.whatCustomerGets}</p>
            </section>
            <section className="glass p-7">
              <h2 className="text-xl">How it works</h2>
              <ul className="m-0 mt-2 flex list-disc flex-col gap-1.5 pl-5 text-muted">{b.howItMakesMoney.map((t) => <li key={t}>{t}</li>)}</ul>
              <h2 className="mt-6 text-xl">What could go wrong</h2>
              <ul className="m-0 mt-2 flex list-disc flex-col gap-1.5 pl-5 text-muted">{b.risks.map((t) => <li key={t}>{t}</li>)}</ul>
            </section>
          </div>

          <WhatItTakes b={b} />

          {niches.length > 0 && (
            <section className="glass p-7">
              <h2 className="text-xl">Pick your niche</h2>
              <p className="mt-1 max-w-[64ch] text-muted">Each niche has limited spots so that not everyone competes in the same market. Scores are estimates from public data and will be replaced by real results.</p>
              <label className="mt-4 block">
                <span className="mb-1 block text-sm font-semibold">Niche</span>
                <select className="field w-full max-w-[420px]" value={chosen} disabled={!!run} onChange={(e) => setNiche(e.target.value)}>
                  {niches.map((n) => <option key={n.name} value={n.name}>{n.name}</option>)}
                </select>
              </label>
              <ul className="m-0 mt-5 flex list-none flex-col gap-2 p-0">
                {niches.map((n, i) => (
                  <li key={n.name} className="tile flex flex-wrap items-center gap-x-5 gap-y-2 p-4" style={n.name === chosen ? { borderColor: 'var(--line-strong)', background: 'var(--fill-strong)' } : undefined}>
                    <span className="w-6 text-faint tabular-nums">{i + 1}</span>
                    <div className="min-w-[200px] flex-1"><div className="font-bold">{n.name}</div><div className="text-sm text-muted">{n.note}</div></div>
                    <div className="w-[140px]"><div className="mb-1 flex justify-between text-xs text-muted"><span>Score</span><span className="tabular-nums">{n.score.toFixed(2)} of 5</span></div><div className="h-1.5 rounded-full bg-[var(--fill-strong)]"><div className="h-full rounded-full bg-[var(--fg)]" style={{ width: `${(n.score / 5) * 100}%` }} /></div></div>
                    <span className="w-[84px] text-right text-sm tabular-nums text-muted">{n.slotsLeft} spots left</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="glass p-7">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-2xl">Setup steps</h2>
                <p className="mt-1 text-muted">{run ? (minutesLeft === 0 ? 'Your part is done.' : `About ${minutesLeft} min of your time left.`) : `Your time: about ${b.steps.filter((s) => s.who === 'you').reduce((n, s) => n + s.minutes, 0)} min across ${b.steps.filter((s) => s.who === 'you').length} steps. Start the business to track progress.`}</p>
              </div>
              {run && <span className="font-bold tabular-nums">{done.length} of {b.steps.length} done</span>}
            </div>
            {run && (
              <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-[var(--fill-strong)]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Setup progress">
                <div className="h-full rounded-full bg-[var(--pos)] transition-[width] duration-300" style={{ width: `${pct}%` }} />
              </div>
            )}
            <ul className="m-0 mt-5 flex list-none flex-col gap-2 p-0">
              {b.steps.map((s, i) => <StepRow key={s.id} step={s} index={i} status={!run ? 'none' : done.includes(s.id) ? 'done' : view?.step?.id === s.id ? 'current' : 'upcoming'} />)}
            </ul>
          </section>

          <Milestones b={b} done={done} started={!!run} />
          <div className="grid gap-4 lg:grid-cols-2">
            <WorkAndSelling b={b} />
            <Approvals b={b} />
          </div>
          <Access b={b} />
          <Rules b={b} />
          <Evidence b={b} />
          <p className="m-0 px-2 text-sm text-faint">Market slots: {b.slotRule}</p>
        </>
      )}
    </div>
  );
}
