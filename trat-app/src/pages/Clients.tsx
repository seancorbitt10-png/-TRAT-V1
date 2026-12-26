import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, Copy } from 'lucide-react';
import { useApp } from '../lib/store';
import { useAuth } from '../lib/authctx';
import { useDesk } from '../lib/deskctx';
import { pickCopy, useCopies } from '../lib/copies';
import { DESK_PROFILES, LEAD_STATUS_LABEL, type LeadStatus } from '../lib/desk';
import { deskError, getConnect, removeClient, saveClient, setLeadStatus, startConnect, testLead, type ConnectView, type DeskClient, type DeskState } from '../lib/deskApi';
import { PLANNED_CUT } from '../lib/pricing';
import { FactsForm } from '../components/FactsForm';
import { copyText, CopyPicker, day, dayTime, Empty, Loading, Notice, PageHead, Panel } from '../components/ui';

const usd = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const STATUS: Record<DeskClient['status'], { text: string; tone: string }> = { draft: { text: 'Details missing', tone: '' }, ready: { text: 'Ready to go live', tone: 'tag-you' }, live: { text: 'Live', tone: 'tag-pos' }, paused: { text: 'Paused', tone: '' } };
const PAY: Record<DeskClient['pay'], string> = { none: 'Not paying yet', active: 'Paying', past_due: 'Payment failed', cancelling: 'Ends soon', cancelled: 'Ended' };

/** The clients of each business copy: how they sign up and pay, their details, their customers' requests and what the AI sent. */
export default function Clients() {
  const auth = useAuth();
  const { state } = useApp();
  const { desk, state: at, error, reload } = useDesk();
  const copies = useCopies();
  const [params, setParams] = useSearchParams();
  const active = pickCopy(copies, params.get('copy'));
  const inst = state.started[active];
  const profile = inst ? DESK_PROFILES[inst.bizId] : undefined;
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState('');
  const [connect, setConnect] = useState<ConnectView | null>(null);
  useEffect(() => {
    if (!auth.session) return;
    void auth.token().then(getConnect).then(setConnect);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.session?.user.id]);

  if (!active || !profile || !inst) {
    return (
      <>
        <PageHead title="Clients">The companies that pay you, and what the AI does for each of them.</PageHead>
        <Empty title="Start a business first" to="/businesses" action="See the businesses">Each business you run has its own clients.</Empty>
      </>
    );
  }
  const mine = (desk?.clients ?? []).filter((c) => c.instanceId === active);
  const copy = desk?.copies.find((c) => c.instanceId === active);
  const link = copy?.links.signup || desk?.signupLinks[active] || '';

  return (
    <>
      <PageHead title="Clients" aside={<CopyPicker copies={copies} active={active} onPick={(id) => { setParams({ copy: id }); setOpen(null); setAdding(false); }} />}>
        For each client, the AI answers every {profile.lead.replace(/ \(.*\)/, '')} within minutes and follows up until the customer books or says no.
      </PageHead>
      {at === 'signed_out' && <Notice>{auth.enabled ? 'Sign in to see your clients.' : "Clients need sign-in, and sign-in isn't set up on this site yet."}</Notice>}
      {error && <Notice tone="bad" title="Your clients didn't load">{error} <button className="link font-bold" onClick={() => void reload()}>Try again</button></Notice>}
      {at === 'loading' && <Panel><Loading label="Loading your clients" rows={4} /></Panel>}
      {desk && (
        <>
          {desk.databaseOld && <Notice tone="warn" title="Some parts are waiting for an update">The site owner still has to update the database.</Notice>}
          {profile.needsLawyer && copy?.held !== false && <Notice tone="warn" title="On hold for a legal review">{profile.needsLawyer}</Notice>}
          {!desk.sending && <Notice title="The AI is writing drafts only">Answers to customers go out once the site owner switches service email on. Until then you see them here and nobody is emailed.</Notice>}

          <Panel title="Your clients" aside={<button className="btn" aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? 'Close' : 'Add one yourself'}</button>}>
            {adding && (
              <div className="mb-6 border-b border-line pb-6">
                <p className="m-0 mb-4 max-w-[66ch] text-muted">Use only details the client gave you. The AI answers from these and nothing else.</p>
                <FactsForm initial={{}} submitLabel="Save this client" onSubmit={async (facts) => {
                  const r = await saveClient(await auth.token(), { bizId: inst.bizId, instanceId: active, facts });
                  if (r.ok) { setAdding(false); setMsg(''); void reload(); } else setMsg(deskError(r.error));
                }} />
                {msg && <p className="m-0 mt-2 font-bold" role="alert">{msg}</p>}
              </div>
            )}
            {mine.length === 0 ? <Empty title="No clients yet">When a shop owner is ready, they sign up on the page below and show up here.</Empty> : (
              <ul className="rule m-0 list-none p-0">
                {mine.map((c) => (
                  <li key={c.id}>
                    <button className="flex min-h-[64px] w-full cursor-pointer flex-wrap items-center gap-x-4 gap-y-1.5 border-0 bg-transparent p-0 py-3 text-left text-fg" onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
                      <span className="min-w-0 flex-1 basis-52"><span className="block truncate text-[17px] font-bold">{c.facts.business || 'Unnamed client'}</span><span className="block text-sm text-muted tabular">{[c.price ? `$${c.price} a month` : '', connect?.enabled ? PAY[c.pay] : '', ((n) => `${n} ${n === 1 ? 'request' : 'requests'}`)(desk.leads.filter((l) => l.client_id === c.id).length)].filter(Boolean).join(', ')}</span></span>
                      <span className={`tag ${c.pay === 'past_due' ? 'tag-neg' : STATUS[c.status].tone}`}>{c.pay === 'past_due' ? 'Payment failed' : STATUS[c.status].text}</span>
                      <ChevronDown size={20} className={`text-muted ${open === c.id ? 'rotate-180' : ''}`} aria-hidden />
                    </button>
                    {open === c.id && <ClientPanel client={c} desk={desk} onChange={reload} />}
                  </li>
                ))}
              </ul>
            )}
            {desk.caps.deskAiLeft !== null && <p className="m-0 mt-4 text-sm text-muted tabular">Room for {desk.caps.clients} clients across your businesses. {desk.caps.deskAiLeft.toLocaleString('en-US')} of {desk.caps.deskAiPerMonth.toLocaleString('en-US')} AI messages left this month.</p>}
          </Panel>

          <SignupPage link={link} price={copy?.price ?? null} setupTo={`/run/${active}`} canPay={!!connect?.ready} />
          <Payments connect={connect} clients={desk.clients} />
        </>
      )}
    </>
  );
}

function SignupPage({ link, price, setupTo, canPay }: { link: string; price: number | null; setupTo: string; canPay: boolean }) {
  const [msg, setMsg] = useState('');
  return (
    <Panel title="Your sign-up page" hint={`Shop owners read what you offer${price ? `, see your price of $${price} a month` : ''}, fill in their details${canPay ? ' and pay' : ''} here. The AI sends them this link when they are ready.`}>
      {!link ? <p className="m-0 text-muted">It appears once you start the <Link className="link" to={setupTo}>setup</Link>.</p> : (
        <div className="flex flex-wrap items-center gap-2">
          <code className="tile min-w-0 max-w-full flex-1 basis-72 truncate px-3 py-2.5 font-sans">{link.replace('https://', '')}</code>
          <button className="btn" onClick={() => void copyText(link, setMsg)}><Copy size={16} aria-hidden /> Copy</button>
          <a className="btn" href={link} target="_blank" rel="noopener noreferrer">See it</a>
        </div>
      )}
      {link && !price && <p className="m-0 mt-3">It shows no price yet. <Link className="link font-bold" to={setupTo}>Set your price</Link></p>}
      {msg && <p className="m-0 mt-2" role="status">{msg}</p>}
    </Panel>
  );
}

function Payments({ connect, clients }: { connect: ConnectView | null; clients: DeskClient[] }) {
  const auth = useAuth();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const go = async () => {
    setBusy(true);
    setMsg('');
    const r = await startConnect(await auth.token());
    if (r.ok && typeof r.j.url === 'string') { window.location.assign(r.j.url); return; }
    setBusy(false);
    setMsg(r.ok ? 'Stripe did not answer. Try again in a minute.' : deskError(r.error));
  };
  const pay = connect?.payments ?? [];
  const total = pay.reduce((a, p) => a + p.amount_cents - p.fee_cents, 0);
  return (
    <Panel id="payments" title="Getting paid">
      {!connect ? <p className="m-0 text-muted">This didn't load. Refresh the page to try again.</p> : !connect.enabled ? (
        <Notice title="Not set up yet">Once the site owner connects Stripe, clients pay you by card on your sign-up page. Until then, agree on payment with each client yourself.</Notice>
      ) : !connect.ready ? (
        <>
          <p className="m-0 max-w-[66ch]">{connect.needs === 'review' ? 'Stripe is checking your details. This can take a day or two, and nothing is needed from you.' : `Clients pay by card into your own Stripe account. Stripe passes ${PLANNED_CUT * 100}% of each payment to $TRAT and keeps its card fee. You need your ID and bank details, and it takes about ten minutes.`}</p>
          {connect.needs !== 'review' && <button className="btn btn-primary mt-4" disabled={busy} onClick={() => void go()}>{busy ? 'Opening Stripe…' : connect.started ? 'Finish on Stripe' : 'Connect Stripe'}</button>}
        </>
      ) : pay.length === 0 ? <p className="m-0 text-muted">Stripe is connected. Payments from the last 30 days show up here.</p> : (
        <>
          <p className="m-0"><span className="num text-[30px]">{usd(total)}</span> <span className="text-muted">to you in the last 30 days, after $TRAT's {PLANNED_CUT * 100}% and before Stripe's card fee</span></p>
          <ul className="rule m-0 mt-3 list-none p-0 tabular">{pay.slice(0, 12).map((p, i) => <li key={i} className="flex justify-between gap-4 py-2.5"><span>{clients.find((c) => c.id === p.client_id)?.facts.business ?? 'A client'} <span className="text-muted">{day(p.paid_at)}</span></span><span>{usd(p.amount_cents - p.fee_cents)}</span></li>)}</ul>
        </>
      )}
      {msg && <p className="m-0 mt-2 font-bold" role="alert">{msg}</p>}
    </Panel>
  );
}

function ClientPanel({ client, desk, onChange }: { client: DeskClient; desk: DeskState; onChange: () => Promise<void> }) {
  const auth = useAuth();
  const [msg, setMsg] = useState('');
  const [sure, setSure] = useState(false);
  const [edit, setEdit] = useState(false);
  const leads = desk.leads.filter((l) => l.client_id === client.id);
  const base = { id: client.id, bizId: client.bizId, instanceId: client.instanceId };
  const setStatus = async (status: 'live' | 'paused') => {
    const r = await saveClient(await auth.token(), { ...base, facts: client.facts, status });
    if (!r.ok) return setMsg(deskError(r.error));
    setMsg(r.j.status === 'live' ? 'Live. New requests to this client are answered from now on.' : r.j.status === 'paused' ? 'Paused. New requests are kept and nobody is emailed.' : 'Some details are still missing, so it could not go live.');
    void onChange();
  };
  return (
    <div className="flex flex-col gap-7 pb-7 pt-2">
      <div className="flex flex-wrap items-center gap-2">
        {client.status !== 'live' && client.status !== 'draft' && <button className="btn btn-primary" onClick={() => void setStatus('live')}>Put live</button>}
        {client.status === 'live' && <button className="btn" onClick={() => void setStatus('paused')}>Pause</button>}
        <button className="btn" aria-expanded={edit} onClick={() => setEdit(!edit)}>{edit ? 'Close details' : 'Edit details'}</button>
        <button className="btn" onClick={() => void copyText(client.intakeLink, setMsg)}><Copy size={16} aria-hidden /> Copy their page</button>
        {sure ? (
          <span className="flex flex-wrap items-center gap-2"><span>This stops the AI and any payment for them.</span><button className="btn btn-danger" onClick={async () => { const r = await removeClient(await auth.token(), client.id); if (r.ok) void onChange(); else setMsg(deskError(r.error)); }}>Yes, remove</button><button className="btn" onClick={() => setSure(false)}>Keep</button></span>
        ) : <button className="btn btn-quiet" onClick={() => setSure(true)}>Remove</button>}
      </div>
      {msg && <p className="m-0 -mt-4 font-bold" role="status">{msg}</p>}
      {edit && (
        <FactsForm initial={client.facts} submitLabel="Save details" onSubmit={async (facts) => {
          const r = await saveClient(await auth.token(), { ...base, facts, status: client.status === 'live' ? 'live' : undefined });
          if (r.ok) { setEdit(false); setMsg('Saved.'); void onChange(); } else setMsg(deskError(r.error));
        }} />
      )}
      <div>
        <h3>Connect their requests</h3>
        <p className="m-0 mt-1 max-w-[70ch] text-muted">{client.leadAddress ? 'Ask the client to forward their request emails here, from their website form, Angi or Thumbtack:' : 'An address for forwarding request emails appears here once the site owner switches receiving on.'}</p>
        {client.leadAddress && <div className="mt-2 flex flex-wrap items-center gap-2"><code className="tile min-w-0 max-w-full truncate px-3 py-2.5 font-sans">{client.leadAddress}</code><button className="btn" onClick={() => void copyText(client.leadAddress, setMsg)}><Copy size={16} aria-hidden /> Copy</button></div>}
        <details className="mt-2 text-muted"><summary className="w-fit cursor-pointer">For their web developer</summary><p className="m-0 mt-1">Post form entries (name, email, phone, message as JSON) to <code className="break-all text-fg">{client.webhook}</code></p></details>
      </div>
      <TestLead client={client} />
      <div>
        <h3>Customer requests</h3>
        {leads.length === 0 ? <p className="m-0 mt-1 text-muted">None yet.</p> : (
          <ul className="rule m-0 mt-1 list-none p-0">
            {leads.map((l) => {
              const sent = desk.messages.filter((m) => m.lead_id === l.id);
              return (
                <li key={l.id} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="min-w-0"><span className="flex flex-wrap items-center gap-2 font-bold">{l.name || l.email || l.phone}{l.urgent && <span className="tag tag-neg">Urgent</span>}</span><span className="block text-sm text-muted">{dayTime(l.created_at)}, from {l.source}</span></span>
                    <label><span className="sr-only">Status of {l.name || 'this request'}</span>
                      <select className="field !min-h-[40px] !py-1.5" value={l.status} disabled={l.status === 'opted_out'} onChange={async (e) => { const r = await setLeadStatus(await auth.token(), l.id, e.target.value); if (r.ok) void onChange(); else setMsg(deskError(r.error)); }}>
                        {(Object.keys(LEAD_STATUS_LABEL) as LeadStatus[]).filter((s) => s !== 'opted_out' || l.status === 'opted_out').map((s) => <option key={s} value={s}>{LEAD_STATUS_LABEL[s]}</option>)}
                      </select>
                    </label>
                  </div>
                  {l.summary && <p className="m-0 mt-1.5">{l.summary}</p>}
                  {l.message && <p className="m-0 mt-1.5 max-w-[70ch] whitespace-pre-wrap text-muted">{l.message}</p>}
                  {sent.length > 0 && (
                    <details className="mt-2"><summary className="w-fit cursor-pointer">{sent.length} {sent.length > 1 ? 'messages' : 'message'} from the AI{sent.some((m) => m.kind === 'draft') ? ', drafts not sent' : ''}</summary>
                      <ul className="m-0 mt-2 flex list-none flex-col gap-3 p-0">{sent.map((m, i) => <li key={i} className="tile max-w-[760px] whitespace-pre-wrap p-4"><strong>{m.kind === 'draft' ? 'Draft, not sent' : m.kind === 'reply' ? 'First answer' : 'Follow-up'}: {m.subject}</strong>{'\n'}{m.body}</li>)}</ul>
                    </details>
                  )}
                  {l.next_at && l.status === 'open' && <p className="m-0 mt-1.5 text-sm text-muted">Next follow-up {day(l.next_at)}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function TestLead({ client }: { client: DeskClient }) {
  const auth = useAuth();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ subject: string; body: string; urgent: boolean } | null>(null);
  const [err, setErr] = useState('');
  return (
    <div>
      <h3>Try it</h3>
      <p className="m-0 mt-1 max-w-[70ch] text-muted">Write what a customer might send and see the AI's answer. Nothing is saved or sent. It uses one AI message.</p>
      <form className="mt-2 flex max-w-[760px] flex-wrap gap-2" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr('');
        const r = await testLead(await auth.token(), client.bizId, client.facts, text);
        setBusy(false);
        if (r.ok) setOut(r.j.draft); else setErr(deskError(r.error));
      }}>
        <input aria-label="Test message" className="field min-w-0 flex-1 basis-64" value={text} maxLength={1500} onChange={(e) => setText(e.target.value)} placeholder="Hi, how soon could you come out?" />
        <button className="btn" disabled={busy || !text.trim()}>{busy ? 'Writing…' : 'See the answer'}</button>
      </form>
      {err && <p className="m-0 mt-2 font-bold" role="alert">{err}</p>}
      {out && <div className="tile mt-3 max-w-[760px] whitespace-pre-wrap p-4" role="status"><strong>{out.urgent ? 'Urgent: ' : ''}{out.subject}</strong>{'\n'}{out.body}</div>}
    </div>
  );
}
