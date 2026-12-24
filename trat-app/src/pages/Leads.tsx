import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/authctx';
import { useApp } from '../lib/store';
import { useDesk } from '../lib/deskctx';
import { getLeads, type Lead } from '../lib/leads';
import { deskError, reportLead } from '../lib/deskApi';
import { getBusiness } from '../lib/businesses';
import { useCopies } from '../lib/copies';
import { day, Empty, Label, Loading, Notice, PageHead, Panel } from '../components/ui';

const ERR: Record<string, string> = {
  not_configured: 'Leads turn on once sign-in and the database are set up for this site.',
  sign_in_required: 'Please sign in again to see your leads.',
  network: "I couldn't reach the server. Check your connection and try again.",
};

/** Shop owners who asked for a service on $TRAT's public pages and were passed to this user. */
export default function Leads() {
  const auth = useAuth();
  const { state } = useApp();
  const { desk } = useDesk();
  const copies = useCopies();
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [err, setErr] = useState('');
  const load = async () => {
    const r = await getLeads(await auth.token());
    if ('leads' in r) { setLeads(r.leads); setErr(''); } else setErr(ERR[r.error] ?? "Your leads didn't load. Try again later.");
  };
  useEffect(() => {
    if (!auth.enabled) return setErr(ERR.not_configured);
    if (auth.session) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.enabled, auth.session?.user.id]);
  const buying = desk?.copies.filter((c) => c.buyLeads) ?? [];

  return (
    <>
      <PageHead title="Leads">Shop owners who asked for one of your services on $TRAT's own pages. They want to hear from you, so answer them first.</PageHead>
      {err ? <Notice tone={auth.enabled ? 'bad' : 'plain'}>{err} {auth.enabled && <button className="link font-bold" onClick={() => void load()}>Try again</button>}</Notice> : leads === null ? <Panel><Loading label="Loading your leads" /></Panel> : leads.length === 0 ? (
        copies.length === 0 ? <Empty title="Start a business first" to="/businesses" action="See the businesses">Leads go to users who run the service the shop owner asked for.</Empty> : <Empty title="No leads yet">When a shop owner in your state asks for a service you run, it shows up here and you get an email.</Empty>
      ) : (
        <Panel>
          <ul className="rule m-0 list-none p-0">{leads.map((l) => <Row key={l.id} l={l} about={(l.instance_id && state.started[l.instance_id]?.name) || (l.business_id && getBusiness(l.business_id)?.name) || ''} onReported={load} />)}</ul>
        </Panel>
      )}
      <Panel title="Where leads come from">
        <ul className="rule m-0 list-none p-0">
          <li className="py-3 first:pt-0"><strong>Free ones</strong><span className="block max-w-[70ch] text-muted">Shop owners who find the public <Link className="link" to="/for-shops">page for shops</Link> on their own. They are shared in turn between users who run that business in that state.</span></li>
          <li className="py-3 last:pb-0"><strong>From ads</strong><span className="block max-w-[70ch] text-muted">{desk?.paidLeads ? <>You can take these for ${desk.paidLeads.price} each, which is what the ad costs us. {buying.length ? `On for ${buying.map((c) => state.started[c.instanceId]?.name ?? 'a business').join(', ')}.` : 'Turn it on under a business, in Setup and switches.'}</> : "Not running yet. $TRAT has no ads out, so you can't be charged for a lead."}</span></li>
        </ul>
      </Panel>
    </>
  );
}

function Row({ l, about, onReported }: { l: Lead; about: string; onReported: () => Promise<void> }) {
  const auth = useAuth();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState('');
  const [msg, setMsg] = useState('');
  const paid = !!l.price_cents;
  return (
    <li className="py-5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3>{l.business_name}</h3>
          <p className="m-0 text-muted">{[l.contact_name, l.area || l.state, about].filter(Boolean).join(', ')}</p>
        </div>
        <span className="tag tabular">{day(l.assigned_at || l.created_at)}{paid ? `, $${(l.price_cents! / 100).toFixed(0)}` : ''}</span>
      </div>
      {l.message && <p className="m-0 mt-2 max-w-[70ch] whitespace-pre-wrap">{l.message}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {l.phone && <a className="btn" href={`tel:${l.phone.replace(/[^\d+]/g, '')}`}>Call {l.phone}</a>}
        {l.email && <a className="btn" href={`mailto:${l.email}`}>Email {l.contact_name.split(' ')[0]}</a>}
        {l.credited_at ? <span className="text-sm text-muted">Reported, and the money is back on your next bill.</span> : l.report ? <span className="text-sm text-muted">Reported. We're looking at it.</span> : paid && !open && <button className="btn btn-quiet" onClick={() => setOpen(true)}>This wasn't real</button>}
      </div>
      {open && !l.report && (
        <form className="mt-3 flex max-w-[620px] flex-col gap-3" onSubmit={async (e) => {
          e.preventDefault();
          const r = await reportLead(await auth.token(), l.id, why);
          if (r.ok) { setOpen(false); void onReported(); } else setMsg(deskError(r.error));
        }}>
          <Label text="What was wrong with it?" hint="Wrong number, spam, or not a business. If we agree, you get the money back."><input className="field w-full" required minLength={5} maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} /></Label>
          <div className="flex gap-2"><button className="btn btn-primary">Report it</button><button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button></div>
          {msg && <p className="m-0 font-bold" role="alert">{msg}</p>}
        </form>
      )}
    </li>
  );
}
