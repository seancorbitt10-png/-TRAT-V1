import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Copy, Search } from 'lucide-react';
import { useApp } from '../lib/store';
import { useAuth } from '../lib/authctx';
import { useDesk } from '../lib/deskctx';
import { pickCopy, useCopies } from '../lib/copies';
import { DESK_PROFILES } from '../lib/desk';
import { approveSequence, closeReply, deskError, findCompanies, queueCompanies, sendReply, type Company, type CompanyReply, type CopyView, type QueueItem } from '../lib/deskApi';
import { NEW_PER_INBOX_PER_DAY, renderCampaign, US_STATES } from '../lib/campaign';
import { footer, FOLLOW_DAYS, STEP_LABEL } from '../lib/outreach';
import { copyText, CopyPicker, day, dayTime, Empty, Label, Loading, Notice, PageHead, Panel, titled } from '../components/ui';

const KIND: Record<string, string> = { interested: 'Interested', question: 'Has a question', not_interested: 'Not interested', unsubscribe: 'Unsubscribed', out_of_office: 'Out of office', other: 'Other' };
const STOPPED: Record<string, string> = { replied: 'They replied', bounced: 'The address did not work', unsubscribed: 'Unsubscribed', removed: 'Business removed', inbox_gone: 'The inbox is gone', taken: 'Someone else reached them first' };
const RESULT: Record<string, string> = { queued: 'Added', no_email: 'No public email found', unsubscribed: 'They unsubscribed', taken: 'Taken by someone else', already_queued: 'Already on your list' };

/** The companies one business is writing to: replies first, then who is being followed up, then finding more. */
export default function Prospects() {
  const { state } = useApp();
  const auth = useAuth();
  const { desk, state: at, error, reload } = useDesk();
  const copies = useCopies();
  const [params, setParams] = useSearchParams();
  const active = pickCopy(copies, params.get('copy'));
  const inst = state.started[active];
  const profile = inst ? DESK_PROFILES[inst.bizId] : undefined;

  if (!active || !profile) {
    return (
      <>
        <PageHead title="Prospects">The companies your business writes to, and what they answered.</PageHead>
        <Empty title="Start a business first" to="/businesses" action="See the businesses">Each business you run has its own list of companies.</Empty>
      </>
    );
  }
  const copy = desk?.copies.find((c) => c.instanceId === active);
  const replies = (desk?.replies ?? []).filter((r) => r.instance_id === active);
  const queue = (desk?.queue ?? []).filter((q) => q.instance_id === active);
  const setUp = !!copy && copy.missing.length === 0;

  return (
    <>
      <PageHead title="Prospects" aside={<CopyPicker copies={copies} active={active} onPick={(copy) => setParams({ copy })} />}>
        Every {profile.client} this business writes to, from the first email to the sign-up.
      </PageHead>
      {at === 'signed_out' && <Notice>{auth.enabled ? 'Sign in to see your prospects.' : "Prospects need sign-in, and sign-in isn't set up on this site yet."}</Notice>}
      {error && <Notice tone="bad" title="Your prospects didn't load">{error} <button className="link font-bold" onClick={() => void reload()}>Try again</button></Notice>}
      {at === 'loading' && <Panel><Loading label="Loading your prospects" rows={4} /></Panel>}
      {desk?.databaseOld && <Notice tone="warn" title="This page opens after an update">The site owner still has to update the database.</Notice>}
      {desk && !desk.databaseOld && (
        <>
          {!setUp && !copy?.held && <Notice tone="warn" title="Finish the setup first">{copy?.missing[0] ? `Next: ${copy.missing[0].label}. ` : ''}<Link className="link font-bold" to={`/run/${active}`}>Continue the setup</Link></Notice>}
          {copy?.held && <Notice tone="warn" title="On hold for a legal review">{profile.needsLawyer}</Notice>}
          {setUp && !desk.cold.on && <Notice title="Email to new companies isn't switched on yet">You can add companies now, and they get their first email once the site owner turns sending on. Or copy the emails below and send them from your own inbox.</Notice>}
          {replies.length > 0 && <Replies replies={replies} onDone={reload} />}
          {copy && setUp && <Find sending={desk.cold.on && desk.cold.may} key={active} copy={copy} kind={profile.client} onAdded={reload} />}
          <Queue items={queue} setUp={setUp} autopilot={!!copy?.autopilot} runTo={`/run/${active}`} />
          {copy && setUp && <AddOne sending={desk.cold.on && desk.cold.may} key={'one' + active} copy={copy} kind={profile.client} onAdded={reload} />}
        </>
      )}
    </>
  );
}

function Replies({ replies, onDone }: { replies: CompanyReply[]; onDone: () => Promise<void> }) {
  const auth = useAuth();
  const [text, setText] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const open = replies.filter((r) => r.status === 'new');
  const old = replies.filter((r) => r.status !== 'new');
  const act = async (id: string, fn: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string) => {
    setBusy(id);
    setMsg('');
    const r = await fn();
    if (r.ok) await onDone();
    setBusy('');
    setMsg(r.ok ? done : deskError(r.error));
  };
  return (
    <Panel title="Replies" hint={open.length ? 'The AI wrote an answer to each one. Change anything, then send it. Their follow-ups already stopped.' : undefined}>
      {open.length === 0 && <p className="m-0 text-muted">Every reply has been handled.</p>}
      <ul className="rule m-0 list-none p-0">
        {open.map((r) => (
          <li key={r.id} className="py-5 first:pt-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h3>{r.company || r.from_email}</h3><span className={`tag ${r.kind === 'interested' ? 'tag-you' : ''}`}>{KIND[r.kind] ?? KIND.other}</span><span className="text-sm text-muted">{dayTime(r.created_at)}</span></div>
            {r.summary && <p className="m-0 mt-1 font-semibold">{r.summary}</p>}
            <blockquote className="m-0 mt-2 max-w-[70ch] whitespace-pre-wrap border-l-2 border-[var(--line-strong)] pl-4 text-muted">{r.text}</blockquote>
            <Label className="mt-4 max-w-[760px]" text="Your answer">
              <textarea className="field w-full" rows={6} value={text[r.id] ?? r.draft} maxLength={2500} onChange={(e) => setText({ ...text, [r.id]: e.target.value })} />
            </Label>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn btn-primary" disabled={busy === r.id || !(text[r.id] ?? r.draft).trim()} onClick={() => void act(r.id, async () => sendReply(await auth.token(), r.id, text[r.id] ?? r.draft), 'Sent.')}>{busy === r.id ? 'One moment…' : `Send to ${r.from_email}`}</button>
              <button className="btn" disabled={busy === r.id} onClick={() => void act(r.id, async () => closeReply(await auth.token(), r.id), 'Closed.')}>Close without answering</button>
            </div>
          </li>
        ))}
      </ul>
      {msg && <p className="m-0 mt-2 font-bold" role="status">{msg}</p>}
      {old.length > 0 && (
        <details className="mt-3"><summary className="w-fit cursor-pointer text-muted">{old.length} handled</summary>
          <ul className="rule m-0 mt-2 list-none p-0">{old.map((r) => <li key={r.id} className="py-2.5"><strong>{r.company || r.from_email}</strong> <span className="text-muted">{KIND[r.kind] ?? KIND.other}, {day(r.created_at)}, {r.status === 'sent' ? 'answered' : 'closed'}. {r.summary}</span></li>)}</ul>
        </details>
      )}
    </Panel>
  );
}

function Find({ copy, kind, sending, onAdded }: { copy: CopyView; kind: string; sending: boolean; onAdded: () => Promise<void> }) {
  const auth = useAuth();
  const [places, setPlaces] = useState(titled(copy.places));
  const [list, setList] = useState<Company[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [out, setOut] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('find');
    setErr('');
    setOut({});
    const r = await findCompanies(await auth.token(), copy.instanceId, places);
    setBusy('');
    if (!r.ok) return setErr(deskError(r.error));
    const got = (r.j.companies ?? []) as Company[];
    setList(got);
    setPicked(got.slice(0, NEW_PER_INBOX_PER_DAY).map((c) => c.id));
  };
  const add = async () => {
    setBusy('add');
    setErr('');
    const r = await queueCompanies(await auth.token(), copy.instanceId, picked);
    setBusy('');
    if (!r.ok) return setErr(deskError(r.error));
    setOut({ ...out, ...(r.j.results as Record<string, string>) });
    setPicked([]);
    void onAdded();
  };
  const left = (list ?? []).filter((c) => !out[c.id]);
  return (
    <Panel title="Find companies" hint={copy.autopilot ? 'The AI already picks new companies for you every weekday. Use this when you want to choose some yourself.' : `Shows ${kind} businesses in ${US_STATES[copy.state] ?? 'your state'} that nobody else on $TRAT is writing to.`}>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => void go(e)}>
        <Label className="min-w-0 flex-1 basis-64" text={`Cities or ZIP codes in ${US_STATES[copy.state] ?? 'your state'}`}><input className="field w-full" value={places} maxLength={400} placeholder="Leave empty for the whole state" onChange={(e) => setPlaces(e.target.value)} /></Label>
        <button className="btn" disabled={!!busy}><Search size={17} aria-hidden /> {busy === 'find' ? 'Looking…' : 'Find companies'}</button>
      </form>
      {err && <p className="m-0 mt-3 font-bold" role="alert">{err}</p>}
      {busy === 'find' && <div className="mt-4"><Loading label="Looking for companies" /></div>}
      {list && busy !== 'find' && (list.length === 0 ? (
        <div className="mt-4"><Empty title="Nobody new here">Try more cities, or leave the box empty to search the whole state.</Empty></div>
      ) : (
        <>
          <ul className="rule m-0 mt-4 list-none border-y border-line p-0" aria-label="Companies found">
            {list.map((c) => (
              <li key={c.id}>
                <label className="flex min-h-[56px] cursor-pointer items-center gap-4 py-2">
                  <input type="checkbox" checked={picked.includes(c.id)} disabled={!!out[c.id] || (!picked.includes(c.id) && picked.length >= NEW_PER_INBOX_PER_DAY)} onChange={() => setPicked(picked.includes(c.id) ? picked.filter((x) => x !== c.id) : [...picked, c.id])} />
                  <span className="min-w-0 flex-1"><span className="block truncate font-bold">{c.name}</span><span className="block truncate text-sm text-muted">{[c.city, c.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')].filter(Boolean).join(', ')}</span></span>
                  {out[c.id] && <span className={`tag ${out[c.id] === 'queued' ? 'tag-pos' : ''}`}>{RESULT[out[c.id]] ?? deskError(out[c.id])}</span>}
                </label>
              </li>
            ))}
          </ul>
          {left.length > 0 && <div className="mt-4 flex flex-wrap items-center gap-3"><button className="btn btn-primary" disabled={!!busy || !picked.length} onClick={() => void add()}>{busy === 'add' ? 'Checking their emails…' : `${sending ? 'Email' : 'Add'} ${picked.length || 'these'} ${picked.length === 1 ? 'company' : 'companies'}`}</button><span className="text-sm text-muted">Up to {NEW_PER_INBOX_PER_DAY} at a time. Each one gets the emails you approved.</span></div>}
          <p className="m-0 mt-3 text-sm text-muted">Company details come from the Overture Maps Foundation's open data, so some may be out of date.</p>
        </>
      ))}
    </Panel>
  );
}

const statusOf = (q: QueueItem) => (q.status === 'stopped' ? (STOPPED[q.stop_reason] ?? 'Stopped') : q.status === 'done' ? 'All emails sent' : q.step === 0 ? 'Waiting for the first email' : `${STEP_LABEL[Math.min(q.step, 2)]} ${q.next_at ? `on ${day(q.next_at)}` : 'next'}`);
function Queue({ items, setUp, autopilot, runTo }: { items: QueueItem[]; setUp: boolean; autopilot: boolean; runTo: string }) {
  const [show, setShow] = useState<'active' | 'done' | 'stopped'>('active');
  const [all, setAll] = useState(false);
  const by = useMemo(() => ({ active: items.filter((q) => q.status === 'queued'), done: items.filter((q) => q.status === 'done'), stopped: items.filter((q) => q.status === 'stopped') }), [items]);
  const list = by[show];
  return (
    <Panel title="Companies being emailed" aside={items.length > 0 ? (
      <div className="seg" role="group" aria-label="Which companies to show">
        {([['active', 'In progress'], ['done', 'Finished'], ['stopped', 'Stopped']] as const).map(([k, l]) => <button key={k} aria-pressed={show === k} onClick={() => { setShow(k); setAll(false); }}>{l} <span className="tabular">{by[k].length}</span></button>)}
      </div>
    ) : undefined}>
      {items.length === 0 ? (
        setUp && !autopilot ? <Empty title="Nobody yet" to={runTo} action="Let the AI find companies">Find some above, or turn on the switch that has the AI do it.</Empty> : <Empty title="Nobody yet">{setUp ? 'The AI adds the first companies on its next weekday run.' : 'Companies show up here once the setup is done.'}</Empty>
      ) : list.length === 0 ? <p className="m-0 text-muted">None right now.</p> : (
        <>
          <ul className="rule m-0 list-none p-0">
            {list.slice(0, all ? undefined : 25).map((q) => (
              <li key={q.id} className="grid gap-x-6 gap-y-0.5 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <span className="min-w-0"><span className="block truncate font-bold">{q.company || q.website}</span><span className="block truncate text-sm text-muted">{[q.city, q.website && q.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), q.source === 'autopilot' ? 'picked by the AI' : 'added by you'].filter(Boolean).join(', ')}</span></span>
                <span className="text-sm sm:text-right">{statusOf(q)}{q.last_sent_at && <span className="block text-muted">Last email {day(q.last_sent_at)}</span>}</span>
              </li>
            ))}
          </ul>
          {!all && list.length > 25 && <button className="btn mt-3" onClick={() => setAll(true)}>Show all {list.length}</button>}
        </>
      )}
    </Panel>
  );
}

/** A company the user found themselves. $TRAT sends the approved emails to it, or the user copies them and sends them by hand. */
function AddOne({ copy, kind, sending, onAdded }: { copy: CopyView; kind: string; sending: boolean; onAdded: () => Promise<void> }) {
  const auth = useAuth();
  const [f, setF] = useState({ company: '', city: '', website: '', to: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const mails = useMemo(() => (copy.campaign ? renderCampaign(copy.campaign, { company: f.company, city: f.city }) : null), [copy.campaign, f.company, f.city]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => { setF({ ...f, [k]: e.target.value }); setMsg(''); };
  if (!mails) return null;
  return (
    <Panel title="Add a company you know" hint="Use the business address shown on their own website or listing, never a personal one.">
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const r = await approveSequence(await auth.token(), { instanceId: copy.instanceId, to: f.to, company: f.company, city: f.city, website: f.website, subject: mails.subject, emails: mails.emails });
        setBusy(false);
        if (!r.ok) return setMsg(deskError(r.error));
        setMsg(`${f.company} is on the list.`);
        setF({ company: '', city: '', website: '', to: '' });
        void onAdded();
      }}>
        <Label text="Company name"><input className="field w-full" required value={f.company} maxLength={120} placeholder={kind} onChange={set('company')} /></Label>
        <Label text="City"><input className="field w-full" value={f.city} maxLength={80} onChange={set('city')} /></Label>
        <Label text="Business email"><input className="field w-full" required type="email" value={f.to} maxLength={200} onChange={set('to')} /></Label>
        <Label text="Website (optional)"><input className="field w-full" value={f.website} maxLength={200} onChange={set('website')} /></Label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button className="btn btn-primary" disabled={busy}>{busy ? 'Adding…' : sending ? 'Add and email them' : 'Add them to the list'}</button>{msg && <span role="status" className="font-bold">{msg}</span>}</div>
      </form>
      <details className="mt-5">
        <summary className="w-fit cursor-pointer font-bold">Send the emails yourself instead</summary>
        <p className="m-0 mt-2 max-w-[66ch] text-muted">Fill in the company name and city above, copy each email, and send it from your own inbox.</p>
        <ul className="rule m-0 mt-2 list-none p-0">
          {mails.emails.map((body, i) => (
            <li key={i} className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-3"><h3>{STEP_LABEL[i]}{i ? `, day ${FOLLOW_DAYS[i]}` : ''}</h3><button type="button" className="btn" onClick={() => void copyText(`Subject: ${i ? 'Re: ' : ''}${mails.subject}\n\n${body}\n\n${footer(copy.sender)}`, setMsg)}><Copy size={16} aria-hidden /> Copy</button></div>
              <p className="m-0 mt-2 max-w-[70ch] whitespace-pre-wrap text-muted">{body}</p>
            </li>
          ))}
        </ul>
      </details>
    </Panel>
  );
}
