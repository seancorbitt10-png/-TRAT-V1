import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '../lib/store';
import { useAuth } from '../lib/authctx';
import { useDesk } from '../lib/deskctx';
import { getBusiness } from '../lib/businesses';
import { getPlaybook } from '../lib/playbook';
import { changeBusinesses, getBilling } from '../lib/agent';
import { deskError, removeCopy } from '../lib/deskApi';
import { iconFor } from '../components/icons';
import { BusinessChat } from '../components/BusinessChat';
import { Setup } from '../components/Setup';
import { Rosette } from '../components/Rosette';
import { day, Notice } from '../components/ui';
import { copyStatus } from './Dashboard';

/** Takes one copy of a business down: the server stops its work first, then the payment for it ends, then it leaves the list. */
function Remove({ instanceId, bizId, name }: { instanceId: string; bizId: string; name: string }) {
  const { stop } = useApp();
  const auth = useAuth();
  const { desk, reload } = useDesk();
  const nav = useNavigate();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const go = async () => {
    setBusy(true);
    setMsg('');
    if (auth.session && desk?.copies.some((c) => c.instanceId === instanceId)) {
      const t = await auth.token();
      const r = await removeCopy(t, instanceId);
      if (!r.ok) { setBusy(false); return setMsg(deskError(r.error)); }
      const bill = await getBilling(t);
      if (!('error' in bill) && bill.enabled && bill.perBusiness && (bill.ownedByBusiness?.[bizId] ?? 0) > 0) {
        const out = await changeBusinesses(t, 'release', bizId);
        if ('error' in out) { setBusy(false); return setMsg('The business stopped, but Stripe could not end the payment. End it under Settings, Manage billing.'); }
      }
      void reload();
    }
    stop(instanceId);
    nav('/businesses');
  };
  return (
    <section className="mt-4 border-t border-line pt-5">
      {!sure ? <button className="btn btn-danger" onClick={() => setSure(true)}>Remove this business</button> : (
        <div className="tile max-w-[620px] p-4" role="group" aria-label={`Remove ${name}`}>
          <p className="m-0">Its emails stop, its chat and drafts are deleted, and you stop paying for it. You can't undo this.</p>
          <div className="mt-3 flex flex-wrap gap-2"><button className="btn btn-danger" disabled={busy} onClick={() => void go()}>{busy ? 'Removing…' : 'Yes, remove'}</button><button className="btn" onClick={() => setSure(false)}>Keep it</button></div>
        </div>
      )}
      {msg && <p className="m-0 mt-3 font-bold" role="alert">{msg}</p>}
    </section>
  );
}

/** One running copy of a business: its setup and switches, and its agent. */
export default function Run() {
  const { instanceId = '' } = useParams();
  const { state } = useApp();
  const { desk } = useDesk();
  const [params, setParams] = useSearchParams();
  const inst = state.started[instanceId];
  const b = inst ? getBusiness(inst.bizId) : undefined;

  if (!inst || !b) {
    return (
      <div className="panel p-7">
        <h1>This business isn't running</h1>
        <p className="m-0 mt-2 text-muted">It may have been removed. The ones you run are on the home page.</p>
        <Link to="/" className="btn btn-primary mt-5">Go home</Link>
      </div>
    );
  }
  const Icon = iconFor(b.icon);
  const ready = !!getPlaybook(b.id) && !b.placeholder;
  const tab = params.get('tab') === 'agent' ? 'agent' : 'setup';
  const s = copyStatus(desk?.copies.find((c) => c.instanceId === instanceId), desk, state.paused);

  return (
    <>
      <Link to="/" className="inline-flex w-fit items-center gap-2 font-bold no-underline hover:underline"><ArrowLeft size={17} aria-hidden /> Home</Link>
      <header className="cert">
        <Rosette seed={inst.bizId + instanceId} className="absolute -right-24 -top-28 w-80 max-w-none sm:right-6" />
        <div className="relative z-[1] flex flex-wrap items-end justify-between gap-5 p-6 sm:p-8">
          <div className="min-w-0">
            <Icon size={26} aria-hidden />
            <h1 className="mt-3">{inst.name}</h1>
            <p className="m-0 mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-muted"><span className={`tag ${s.tone}`}>{s.text}</span> Started {day(inst.at)} <Link to={`/businesses/${b.id}`} className="link">About this business</Link></p>
          </div>
        </div>
      </header>
      <div className="seg w-fit" role="tablist" aria-label="Parts of this business">
        <button role="tab" aria-selected={tab === 'setup'} onClick={() => setParams({}, { replace: true })}>Setup and switches</button>
        <button role="tab" aria-selected={tab === 'agent'} onClick={() => setParams({ tab: 'agent' }, { replace: true })}>Agent and drafts</button>
      </div>
      {tab === 'setup' ? <Setup instanceId={instanceId} bizId={inst.bizId} name={inst.name} /> : ready ? <BusinessChat id={instanceId} name={inst.name} /> : <Notice>This business has no plan yet, so the agent can't work on it.</Notice>}
      {tab === 'setup' && <Remove instanceId={instanceId} bizId={inst.bizId} name={inst.name} />}
    </>
  );
}
