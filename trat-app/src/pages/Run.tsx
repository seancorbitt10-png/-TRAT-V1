import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '../lib/store';
import { getBusiness } from '../lib/businesses';
import { getPlaybook } from '../lib/playbook';
import { PlanBadge } from '../components/Badges';
import { iconFor } from '../components/icons';
import { BusinessChat } from '../components/BusinessChat';
import { ProspectFinder } from '../components/ProspectFinder';
import { DESK_PROFILES } from '../lib/desk';

/** One running copy of a business: its own chat, drafts and progress. */
export default function Run() {
  const { instanceId = '' } = useParams();
  const { state, stop } = useApp();
  const nav = useNavigate();
  const [sure, setSure] = useState(false);
  const inst = state.started[instanceId];
  const b = inst ? getBusiness(inst.bizId) : undefined;

  if (!inst || !b) {
    return (
      <div className="glass p-8">
        <h1 className="text-3xl">This business isn't running</h1>
        <p className="mt-2 text-muted">It may have been removed. Your running businesses are listed on the dashboard.</p>
        <Link to="/businesses" className="btn mt-5">Browse businesses</Link>
      </div>
    );
  }

  const Icon = iconFor(b.icon);
  const pb = getPlaybook(b.id);
  const ready = !!pb && !b.placeholder;

  return (
    <div className="flex flex-col gap-4">
      <Link to="/" className="inline-flex w-fit items-center gap-2 font-semibold text-muted no-underline hover:text-fg"><ArrowLeft size={16} aria-hidden /> Dashboard</Link>

      <header className="glass p-6 sm:p-8" style={{ ['--tint' as string]: `var(--plan-${b.plan})` }}>
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-3xl" style={{ background: `color-mix(in srgb, var(--plan-${b.plan}) 22%, transparent)`, color: `var(--plan-${b.plan})` }}><Icon size={28} aria-hidden /></span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3"><h1 className="text-[clamp(26px,3vw,38px)] leading-tight">{inst.name}</h1><PlanBadge plan={b.plan} /></div>
              <p className="mt-1 text-sm text-muted">
                Started {new Date(inst.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                {inst.niche ? ` · Serving: ${inst.niche}` : ''}
                {' · '}<Link to={`/businesses/${b.id}`} className="underline">About this business</Link>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {b.id in DESK_PROFILES && <Link to={`/prospects?copy=${instanceId}`} className="btn btn-primary">Prospects</Link>}
            {b.id in DESK_PROFILES && <Link to={`/clients?copy=${instanceId}`} className="btn">Clients</Link>}
            {sure ? (
              <>
                <span className="text-sm text-muted" id="remove-warning">This deletes this copy's chat and drafts.</span>
                <button className="btn" aria-describedby="remove-warning" onClick={() => { stop(instanceId); nav('/businesses'); }}>Yes, remove</button>
                <button className="btn" onClick={() => setSure(false)}>Cancel</button>
              </>
            ) : (
              <button className="btn" onClick={() => setSure(true)}>Remove from my businesses</button>
            )}
          </div>
        </div>
      </header>

      {ready ? <BusinessChat id={instanceId} name={inst.name} /> : <p className="glass p-6 text-muted">This business has no plan yet, so the agent can't work on it.</p>}
      {ready && pb?.tasks.some((t) => t.actions.some((a) => a.id === 'auto')) && <ProspectFinder playbook={pb} niche={inst.niche} />}
    </div>
  );
}
