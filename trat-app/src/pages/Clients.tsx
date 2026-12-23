import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Copy, Inbox, MessageSquare, Plus, Send, Trash2, TriangleAlert, UserPlus } from 'lucide-react';
import { useApp } from '../lib/store';
import { useAuth } from '../lib/authctx';
import { pickCopy, useCopies } from '../lib/copies';
import { DESK_PROFILES, FACT_FIELDS, LEAD_STATUS_LABEL, parseFacts, type ClientFacts, type LeadStatus } from '../lib/desk';
import { closeReply, deskError, getDesk, removeClient, saveClient, sendReply, setLeadStatus, signupLink, testLead, type DeskClient, type DeskState } from '../lib/deskApi';

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const STATUS_LABEL: Record<DeskClient['status'], string> = { draft: 'Details missing', ready: 'Ready to go live', live: 'Live', paused: 'Paused' };

async function copyText(text: string, done: (m: string) => void) {
  try {
    await navigator.clipboard.writeText(text);
    done('Copied.');
  } catch {
    done('Your browser did not allow copying. Select the text and copy it by hand.');
  }
}

/** The clients of each business copy: their details, their leads and what the AI sent. Plus replies from prospects. */
export default function Clients() {
  const auth = useAuth();
  const { state, set } = useApp();
  const copies = useCopies();
  const [params, setParams] = useSearchParams();
  const active = pickCopy(copies, params.get('copy'));
  const inst = state.started[active];
  const profile = inst ? DESK_PROFILES[inst.bizId] : undefined;
  const [desk, setDesk] = useState<DeskState | null>(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const signedIn = auth.enabled && !!auth.session;

  const load = async () => {
    const r = await getDesk(await auth.token());
    if ('error' in r) setErr(deskError(r.error));
    else { setDesk(r); setErr(''); }
  };
  useEffect(() => {
    if (signedIn) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn]);

  if (!active || !profile || !inst) {
    return (
      <div className="glass p-8" role="status">
        <h1 className="text-3xl">Clients</h1>
        <p className="mt-2 max-w-prose text-muted">Start a business first. Each business you run has its own clients.</p>
        <Link to="/businesses" className="btn btn-primary mt-5">See the businesses</Link>
      </div>
    );
  }
  if (!signedIn) {
    return (
      <div className="glass p-8" role="status">
        <h1 className="text-3xl">Clients</h1>
        <p className="mt-2 max-w-prose text-muted">{auth.enabled ? 'Sign in to see your clients.' : 'Clients need sign-in, and sign-in is not set up on this site yet.'}</p>
      </div>
    );
  }
  const mine = (desk?.clients ?? []).filter((c) => c.instanceId === active);
  const replies = (desk?.replies ?? []).filter((r) => r.status === 'new' && (!r.business_id || r.business_id === inst.bizId));

  return (
    <div className="flex flex-col gap-4">
      <header className="glass p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[clamp(26px,3vw,38px)] leading-tight">Clients</h1>
            <p className="mt-1 max-w-[64ch] text-muted">Each client's desk answers their {profile.lead}s within minutes and follows up until the person books, says no or unsubscribes.</p>
          </div>
          {copies.length > 1 && (
            <label className="text-sm">
              <span className="mb-1 block font-semibold">Business</span>
              <select className="field" value={active} onChange={(e) => { setParams({ copy: e.target.value }); setOpen(null); }}>
                {copies.map(([id, i]) => <option key={id} value={id}>{i.name}{i.niche ? ` (${i.niche})` : ''}</option>)}
              </select>
            </label>
          )}
        </div>
        {desk && (
          <ul className="m-0 mt-4 flex list-none flex-wrap gap-2 p-0 text-sm" aria-label="Desk status">
            <li className="tile px-3 py-1.5">{desk.sending ? 'Email sending is on' : 'Email sending is off: the AI writes drafts, nobody is emailed'}</li>
            <li className="tile px-3 py-1.5">{desk.inbound ? 'Lead addresses are receiving' : 'Lead addresses switch on once receiving is set up'}</li>
            <li className="tile px-3 py-1.5">{mine.length} of {desk.caps.clients} clients across your businesses</li>
            {desk.caps.deskAiLeft !== null && <li className="tile px-3 py-1.5">{desk.caps.deskAiLeft} of {desk.caps.deskAiPerMonth} AI messages left this month</li>}
          </ul>
        )}
        {profile.needsLawyer && <p className="m-0 mt-3 flex items-start gap-2 text-sm"><TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden style={{ color: 'var(--plan-pro)' }} /> {profile.needsLawyer}</p>}
        {err && <p className="m-0 mt-3 text-sm" role="alert">{err}</p>}
      </header>

      {replies.length > 0 && <Replies replies={replies} onDone={load} />}

      <SignupLink bizId={inst.bizId} instanceId={active} existing={desk?.signupLinks[active]} onSaveToSender={(link) => set({ sender: { ...state.sender, signup: link } })} />

      <section className="glass p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl">Your clients</h2>
          <button className="btn" onClick={() => setAdding(!adding)}><Plus size={16} aria-hidden /> Add a client yourself</button>
        </div>
        {adding && <ClientForm bizId={inst.bizId} instanceId={active} onSaved={() => { setAdding(false); void load(); }} />}
        {mine.length === 0 ? (
          <p className="m-0 mt-3 text-sm text-muted">No clients yet. When a prospect is ready, send them your sign-up link above, or add them yourself.</p>
        ) : (
          <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
            {mine.map((c) => (
              <li key={c.id} className="tile p-3">
                <button className="flex w-full flex-wrap items-center justify-between gap-2 text-left" onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
                  <span className="font-bold">{c.facts.business || 'Unnamed client'}</span>
                  <span className="text-sm text-muted">{STATUS_LABEL[c.status]} · {(desk?.leads ?? []).filter((l) => l.client_id === c.id).length} leads</span>
                </button>
                {open === c.id && desk && <ClientPanel client={c} desk={desk} onChange={load} />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function SignupLink({ bizId, instanceId, existing, onSaveToSender }: { bizId: string; instanceId: string; existing?: string; onSaveToSender: (l: string) => void }) {
  const auth = useAuth();
  const [link, setLink] = useState(existing ?? '');
  const [msg, setMsg] = useState('');
  useEffect(() => setLink(existing ?? ''), [existing]);
  const make = async () => {
    const r = await signupLink(await auth.token(), bizId, instanceId);
    if (r.ok) setLink(String(r.j.link));
    else setMsg(deskError(r.error));
  };
  return (
    <section className="glass p-5" aria-label="Client sign-up link">
      <h2 className="flex items-center gap-2 text-xl"><UserPlus size={20} aria-hidden /> Client sign-up link</h2>
      <p className="m-0 mt-1 max-w-prose text-sm text-muted">New clients fill in their business details here after they pay you. Each one appears below as Ready to go live, and starts once you put it live.</p>
      {link ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code className="tile max-w-full truncate px-3 py-2 text-sm">{link}</code>
          <button className="btn" onClick={() => void copyText(link, setMsg)}><Copy size={16} aria-hidden /> Copy</button>
          <button className="btn" onClick={() => { onSaveToSender(link); setMsg('Saved to Your email details, so the AI can send it to prospects who are ready.'); }}>Use in my emails</button>
        </div>
      ) : (
        <button className="btn btn-primary mt-3" onClick={() => void make()}>Make my sign-up link</button>
      )}
      {msg && <p className="m-0 mt-2 text-sm" role="status">{msg}</p>}
    </section>
  );
}

function FactsForm({ initial, onSubmit, submitLabel, busy }: { initial: Partial<ClientFacts>; onSubmit: (f: Partial<ClientFacts>) => void; submitLabel: string; busy?: boolean }) {
  const [f, setF] = useState<Partial<ClientFacts>>(initial);
  const { missing } = parseFacts(f);
  return (
    <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSubmit(f); }}>
      {FACT_FIELDS.map((x) => (
        <label key={x.key} className={`text-sm ${x.max > 300 ? 'sm:col-span-2' : ''}`}>
          <span className="mb-1 block font-semibold">{x.label}{x.required ? '' : ' (optional)'}</span>
          {x.max > 300 ? (
            <textarea className="field min-h-20 w-full" value={f[x.key] ?? ''} maxLength={x.max} placeholder={x.hint} onChange={(e) => setF({ ...f, [x.key]: e.target.value })} />
          ) : (
            <input className="field w-full" value={f[x.key] ?? ''} maxLength={x.max} placeholder={x.hint} onChange={(e) => setF({ ...f, [x.key]: e.target.value })} />
          )}
        </label>
      ))}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button className="btn btn-primary" disabled={busy}>{submitLabel}</button>
        <span className="text-sm text-muted" role="status">{missing.length ? `Still needed: ${missing.map((k) => FACT_FIELDS.find((x) => x.key === k)?.label).join(', ')}.` : 'Complete.'}</span>
      </div>
    </form>
  );
}

function ClientForm({ bizId, instanceId, onSaved }: { bizId: string; instanceId: string; onSaved: () => void }) {
  const auth = useAuth();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-3 border-t border-line pt-3">
      <p className="m-0 text-sm text-muted">Use only details the client gave you. The AI answers from these and nothing else.</p>
      <FactsForm initial={{}} busy={busy} submitLabel="Save client" onSubmit={async (facts) => {
        setBusy(true);
        const r = await saveClient(await auth.token(), { bizId, instanceId, facts });
        setBusy(false);
        if (r.ok) onSaved();
        else setMsg(deskError(r.error));
      }} />
      {msg && <p className="m-0 mt-2 text-sm" role="alert">{msg}</p>}
    </div>
  );
}

function ClientPanel({ client, desk, onChange }: { client: DeskClient; desk: DeskState; onChange: () => void }) {
  const auth = useAuth();
  const [msg, setMsg] = useState('');
  const [sure, setSure] = useState(false);
  const [edit, setEdit] = useState(false);
  const leads = desk.leads.filter((l) => l.client_id === client.id);
  const msgs = useMemo(() => desk.messages, [desk.messages]);
  const setStatus = async (status: 'live' | 'paused') => {
    const r = await saveClient(await auth.token(), { id: client.id, bizId: client.bizId, instanceId: client.instanceId, facts: client.facts, status });
    if (!r.ok) return setMsg(deskError(r.error));
    setMsg(r.j.status === 'live' ? 'Live. New leads to this client are answered from now on.' : r.j.status === 'paused' ? 'Paused. Leads are kept, nobody is emailed.' : 'Some details are still missing, so it could not go live.');
    onChange();
  };
  return (
    <div className="mt-3 flex flex-col gap-5 border-t border-line pt-3">
      <div className="flex flex-wrap gap-2">
        {client.status !== 'live' && <button className="btn btn-primary" onClick={() => void setStatus('live')}>Put live</button>}
        {client.status === 'live' && <button className="btn" onClick={() => void setStatus('paused')}>Pause</button>}
        <button className="btn" onClick={() => setEdit(!edit)}>Edit details</button>
        {sure ? (
          <span className="flex items-center gap-2"><button className="btn" onClick={async () => { const r = await removeClient(await auth.token(), client.id); if (r.ok) onChange(); else setMsg(deskError(r.error)); }}>Yes, remove</button><button className="btn" onClick={() => setSure(false)}>Cancel</button></span>
        ) : (
          <button className="btn" onClick={() => setSure(true)}><Trash2 size={16} aria-hidden /> Remove</button>
        )}
      </div>
      {msg && <p className="m-0 text-sm" role="status">{msg}</p>}
      {edit && (
        <FactsForm initial={client.facts} submitLabel="Save details" onSubmit={async (facts) => {
          const r = await saveClient(await auth.token(), { id: client.id, bizId: client.bizId, instanceId: client.instanceId, facts, status: client.status === 'live' ? 'live' : undefined });
          if (r.ok) { setEdit(false); onChange(); } else setMsg(deskError(r.error));
        }} />
      )}
      <div>
        <h3 className="text-lg">How leads reach this desk</h3>
        <ul className="m-0 mt-2 flex list-disc flex-col gap-1 pl-5 text-sm text-muted">
          <li>{client.leadAddress ? <>Forward lead emails (from Angi, Thumbtack, web forms, ad forms) to <code className="text-fg">{client.leadAddress}</code>. The AI reads each one and answers the customer.</> : 'A forwarding address appears here once receiving is set up for this site.'}</li>
          <li>Or send form entries to this webhook (name, email, phone, message as JSON): <code className="break-all text-fg">{client.webhook}</code></li>
          {client.status === 'draft' && <li>Or send the client this form to fill in their details: <code className="break-all text-fg">{client.intakeLink}</code></li>}
        </ul>
      </div>
      <TestLead client={client} />
      <div>
        <h3 className="flex items-center gap-2 text-lg"><Inbox size={18} aria-hidden /> Leads</h3>
        {leads.length === 0 ? <p className="m-0 mt-1 text-sm text-muted">No leads yet.</p> : (
          <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
            {leads.map((l) => {
              const sent = msgs.filter((m) => m.lead_id === l.id);
              return (
                <li key={l.id} className="rounded-2xl border border-line p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{l.urgent && <span style={{ color: 'var(--neg, #ff6b6b)' }}>Urgent · </span>}{l.name || l.email || l.phone} <span className="font-normal text-muted">· {l.source} · {when(l.created_at)}</span></span>
                    <label>
                      <span className="sr-only">Status for {l.name || 'this lead'}</span>
                      <select className="field" value={l.status} disabled={l.status === 'opted_out'} onChange={async (e) => { const r = await setLeadStatus(await auth.token(), l.id, e.target.value); if (r.ok) onChange(); else setMsg(deskError(r.error)); }}>
                        {(Object.keys(LEAD_STATUS_LABEL) as LeadStatus[]).filter((s) => s !== 'opted_out' || l.status === 'opted_out').map((s) => <option key={s} value={s}>{LEAD_STATUS_LABEL[s]}</option>)}
                      </select>
                    </label>
                  </div>
                  {l.message && <p className="m-0 mt-1 whitespace-pre-wrap text-muted">{l.message}</p>}
                  {l.summary && <p className="m-0 mt-1">{l.summary}</p>}
                  {sent.length > 0 && (
                    <details className="mt-1"><summary className="cursor-pointer text-muted">{sent.length} message{sent.length > 1 ? 's' : ''} from the AI{sent.some((m) => m.kind === 'draft') ? ' (drafts were not sent)' : ''}</summary>
                      <ul className="m-0 mt-1 flex list-none flex-col gap-2 p-0">{sent.map((m, i) => <li key={i} className="whitespace-pre-wrap"><strong>{m.kind === 'draft' ? 'Draft, not sent' : m.kind === 'reply' ? 'First reply' : 'Follow-up'}:</strong> {m.subject}{'\n'}{m.body}</li>)}</ul>
                    </details>
                  )}
                  {l.next_at && l.status === 'open' && <p className="m-0 mt-1 text-xs text-faint">Next follow-up {when(l.next_at)}</p>}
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
      <h3 className="flex items-center gap-2 text-lg"><MessageSquare size={18} aria-hidden /> Try a test lead</h3>
      <p className="m-0 mt-1 text-sm text-muted">Write what a customer might send. You see the AI's reply here. Nothing is saved or sent, and it counts as one AI message.</p>
      <form className="mt-2 flex gap-2" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr('');
        const r = await testLead(await auth.token(), client.bizId, client.facts, text);
        setBusy(false);
        if (r.ok) setOut(r.j.draft); else setErr(deskError(r.error));
      }}>
        <input aria-label="Test message" className="field flex-1" value={text} maxLength={1500} onChange={(e) => setText(e.target.value)} placeholder="Hi, how soon could you come out?" />
        <button className="btn btn-primary" disabled={busy || !text.trim()}>{busy ? 'Writing…' : 'Try it'}</button>
      </form>
      {err && <p className="m-0 mt-2 text-sm" role="alert">{err}</p>}
      {out && <div className="mt-2 whitespace-pre-wrap rounded-2xl border border-line p-3 text-sm"><strong>{out.urgent ? 'Urgent · ' : ''}{out.subject}</strong>{'\n'}{out.body}</div>}
    </div>
  );
}

function Replies({ replies, onDone }: { replies: DeskState['replies']; onDone: () => void }) {
  const auth = useAuth();
  const [text, setText] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  return (
    <section className="glass p-5" aria-label="Replies from prospects">
      <h2 className="flex items-center gap-2 text-xl"><Send size={20} aria-hidden /> Replies from prospects</h2>
      <p className="m-0 mt-1 text-sm text-muted">The AI sorted these and wrote an answer. Read it, change anything, then send it or close it. Their follow-ups already stopped.</p>
      <ul className="m-0 mt-3 flex list-none flex-col gap-3 p-0">
        {replies.map((r) => (
          <li key={r.id} className="tile p-3 text-sm">
            <p className="m-0 font-semibold">{r.from_email} · {r.kind.replace('_', ' ')} · {when(r.created_at)}</p>
            {r.summary && <p className="m-0 mt-1">{r.summary}</p>}
            <p className="m-0 mt-1 whitespace-pre-wrap text-muted">{r.text}</p>
            <label className="mt-2 block"><span className="mb-1 block font-semibold">Your answer</span>
              <textarea className="field min-h-24 w-full" value={text[r.id] ?? r.draft} maxLength={2500} onChange={(e) => setText({ ...text, [r.id]: e.target.value })} />
            </label>
            <div className="mt-2 flex gap-2">
              <button className="btn btn-primary" onClick={async () => { const x = await sendReply(await auth.token(), r.id, text[r.id] ?? r.draft); if (x.ok) { setMsg('Sent.'); onDone(); } else setMsg(deskError(x.error)); }}>Send</button>
              <button className="btn" onClick={async () => { const x = await closeReply(await auth.token(), r.id); if (x.ok) onDone(); else setMsg(deskError(x.error)); }}>Close without answering</button>
            </div>
          </li>
        ))}
      </ul>
      {msg && <p className="m-0 mt-2 text-sm" role="status">{msg}</p>}
    </section>
  );
}
