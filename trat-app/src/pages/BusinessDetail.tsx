import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, TriangleAlert } from 'lucide-react';
import { useApp } from '../lib/store';
import { getBusiness } from '../lib/businesses';
import { getPlaybook } from '../lib/playbook';
import { useAgent } from '../lib/useAgent';
import { PlanBadge } from '../components/Badges';
import { iconFor } from '../components/icons';
import { MAX_BUSINESSES, canStart } from '../lib/instances';
import { SuiteParts } from './Businesses';
import catalog from '../data/catalog.json';

export default function BusinessDetail() {
  const { id = '' } = useParams();
  const b = getBusiness(id);
  const { state, start } = useApp();
  const { kickoff } = useAgent();
  const nav = useNavigate();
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
  const ready = !!getPlaybook(b.id) && !b.placeholder;
  const inUse = Object.keys(state.started).length;
  const room = canStart(state.started);
  const copies = Object.entries(state.started).filter(([, i]) => i.bizId === b.id).sort((x, y) => x[1].at.localeCompare(y[1].at));

  const begin = () => {
    const niche = focus.trim() || undefined;
    const inst = start(b.id, niche);
    if (!inst) return;
    setFocus('');
    void kickoff(inst.id, niche ? { 'Who they want to serve': niche.slice(0, 120) } : undefined, inst);
    nav(`/run/${inst.id}`);
  };

  return (
    <div className="flex flex-col gap-4">
      <Link to="/businesses" className="inline-flex w-fit items-center gap-2 font-semibold text-muted no-underline hover:text-fg"><ArrowLeft size={16} aria-hidden /> Businesses</Link>

      {/* Top box. Left empty on purpose beyond the name and icon, so its design can be added here later. */}
      <header className="glass min-h-[170px] p-6 sm:p-8" style={{ ['--tint' as string]: `var(--plan-${b.plan})` }}>
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-3xl" style={{ background: `color-mix(in srgb, var(--plan-${b.plan}) 22%, transparent)`, color: `var(--plan-${b.plan})` }}><Icon size={28} aria-hidden /></span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3"><h1 className="text-[clamp(26px,3vw,38px)] leading-tight">{b.name}</h1><PlanBadge plan={b.plan} /></div>
            </div>
          </div>
        </div>
      </header>

      <section className="glass p-7">
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="text-xl">What it is</h2>
            <p className="mt-2 max-w-[70ch] text-muted">{b.tagline} {b.whatCustomerGets}</p>
          </div>
          {b.id in catalog.suites && (
            <div>
              <h2 className="text-xl">What's in it</h2>
              <p className="mt-2 max-w-[70ch] text-muted">One business, built in parts for the same shops. Only the part marked running now works today. The others are planned and are not built yet.</p>
              <div className="mt-3"><SuiteParts bizId={b.id} detailed /></div>
            </div>
          )}
          <div>
            <h2 className="text-xl">Who does what</h2>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <div className="tile p-4"><h3 className="text-base">You</h3><ul className="m-0 mt-2 flex list-disc flex-col gap-1 pl-5 text-sm text-muted">{catalog.youDo.map((t) => <li key={t}>{t}</li>)}</ul></div>
              <div className="tile p-4"><h3 className="text-base">The AI</h3><ul className="m-0 mt-2 flex list-disc flex-col gap-1 pl-5 text-sm text-muted">{catalog.aiDoes.map((t) => <li key={t}>{t}</li>)}</ul></div>
            </div>
          </div>
          <div>
            <h2 className="text-xl">How it works</h2>
            <ul className="m-0 mt-2 flex list-disc flex-col gap-1.5 pl-5 text-muted">{b.howItMakesMoney.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
          <div>
            <h2 className="text-xl">What you sell</h2>
            <p className="mt-2 max-w-[70ch] text-muted">{b.whatYouSell}</p>
          </div>
        </div>
        <div className="mt-7 flex flex-col gap-3 border-t border-line pt-6 sm:max-w-[460px]">
          {copies.length > 0 && (
            <div>
              <h2 className="text-lg">Your copies of this business</h2>
              <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
                {copies.map(([id, i]) => (
                  <li key={id} className="tile flex items-center gap-3 p-3">
                    <span className="min-w-0 flex-1"><span className="font-bold">{i.name}</span>{i.niche && <span className="block truncate text-sm text-muted">Serving: {i.niche}</span>}</span>
                    <Link to={`/run/${id}`} className="btn">Open</Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="m-0 text-sm text-muted" aria-live="polite">{inUse} of {MAX_BUSINESSES} businesses in use. You can run the same business more than once, for example for two different niches.</p>
          {b.startQuestion && ready && room && (
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">{b.startQuestion.label}</span>
              <input className="field w-full" value={focus} maxLength={120} placeholder={b.startQuestion.placeholder} onChange={(e) => setFocus(e.target.value)} />
            </label>
          )}
          <button className="btn btn-primary" disabled={!ready || !room} aria-describedby={!room ? 'cap-note' : undefined} onClick={begin}>
            {!ready ? 'Not available yet' : copies.length ? 'Start another copy' : 'Start business'}
          </button>
          {ready && !room && <p id="cap-note" className="m-0 text-sm text-muted">You're running {MAX_BUSINESSES} of {MAX_BUSINESSES} businesses. Remove one to start another.</p>}
        </div>
      </section>


      <section className="glass flex gap-4 !rounded-[22px] p-5" style={{ borderColor: 'color-mix(in srgb, var(--plan-pro) 45%, var(--line))' }}>
        <TriangleAlert className="mt-0.5 shrink-0" size={20} style={{ color: 'var(--plan-pro)' }} aria-hidden />
        <p className="m-0"><span className="font-bold">No guarantees.</span> Nothing here predicts what you will earn, and most new businesses earn little or nothing at first. The agent does the writing and organizing. You create accounts, make payments and approve anything that goes to other people.</p>
      </section>
    </div>
  );
}
