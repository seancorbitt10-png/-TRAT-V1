import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, TriangleAlert } from 'lucide-react';
import { useApp } from '../lib/store';
import { getBusiness } from '../lib/businesses';
import { getPlaybook } from '../lib/playbook';
import { useAgent } from '../lib/useAgent';
import { PlanBadge } from '../components/Badges';
import { iconFor } from '../components/icons';
import { BusinessChat } from '../components/BusinessChat';

export default function BusinessDetail() {
  const { id = '' } = useParams();
  const b = getBusiness(id);
  const { state, start, stop } = useApp();
  const { kickoff } = useAgent();
  const [focus, setFocus] = useState('');
  const [sure, setSure] = useState(false);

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
  const ready = !!getPlaybook(b.id) && !b.placeholder;

  const begin = () => {
    const niche = focus.trim() || undefined;
    start(b.id, niche);
    void kickoff(b.id, niche ? { 'Who they want to serve': niche.slice(0, 120) } : undefined);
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
              {run && <p className="mt-1 text-sm text-muted">Started {new Date(run.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}{run.niche ? ` · Serving: ${run.niche}` : ''}</p>}
            </div>
          </div>
          {run && (
            <div className="flex items-center gap-2">
              {sure ? (
                <>
                  <span className="text-sm text-muted">This deletes the chat and drafts.</span>
                  <button className="btn" onClick={() => { stop(b.id); setSure(false); }}>Yes, remove</button>
                  <button className="btn" onClick={() => setSure(false)}>Cancel</button>
                </>
              ) : (
                <button className="btn" onClick={() => setSure(true)}>Remove from my businesses</button>
              )}
            </div>
          )}
        </div>
      </header>

      <section className="glass p-7">
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="text-xl">What it is</h2>
            <p className="mt-2 max-w-[70ch] text-muted">{b.tagline} {b.whatCustomerGets}</p>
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
        <div className="mt-7 flex flex-col gap-3 border-t border-line pt-6 sm:max-w-[420px]">
          {b.startQuestion && ready && !run && (
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">{b.startQuestion.label}</span>
              <input className="field w-full" value={focus} maxLength={120} placeholder={b.startQuestion.placeholder} onChange={(e) => setFocus(e.target.value)} />
            </label>
          )}
          <button className="btn btn-primary" disabled={!ready || !!run} onClick={begin}>{run ? 'Started' : ready ? 'Start business' : 'Not available yet'}</button>
        </div>
      </section>

      {run && ready && <BusinessChat b={b} />}

      <section className="glass flex gap-4 !rounded-[22px] p-5" style={{ borderColor: 'color-mix(in srgb, var(--plan-pro) 45%, var(--line))' }}>
        <TriangleAlert className="mt-0.5 shrink-0" size={20} style={{ color: 'var(--plan-pro)' }} aria-hidden />
        <p className="m-0"><span className="font-bold">No guarantees.</span> Nothing here predicts what you will earn, and most new businesses earn little or nothing at first. The agent does the writing and organizing. You create accounts, make payments and approve anything that goes to other people.</p>
      </section>
    </div>
  );
}
