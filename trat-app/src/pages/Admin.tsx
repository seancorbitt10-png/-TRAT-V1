import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check as Tick, X } from 'lucide-react';
import { useAuth } from '../lib/authctx';
import { useDesk } from '../lib/deskctx';
import { admin, deskError } from '../lib/deskApi';
import { getBusiness } from '../lib/businesses';
import { parsePoolCsv, POOL_BATCH } from '../lib/poolfile';
import { US_STATES } from '../lib/campaign';
import { copyText, day, dayTime, Label, Loading, Notice, PageHead, Panel } from '../components/ui';
import { NotFoundBody } from './NotFound';

interface Check { id: string; group: string; label: string; ok: boolean; detail: string; vars: string[] }
interface Box { id: string; email: string; host: string; status: string; readyAt: string; dailyLimit: number; inUse: boolean; note: string; lastSent: string | null }
interface Request { id: string; at: string; business: string; contact: string; phone: string; email: string; area: string; state: string; bizId: string; message: string; ad: boolean; assigned: boolean; report: string; price: number }
interface View { checks: Check[]; tick: string | null; warmupDays: number; counts: { users: number | null; copies: number | null; clients: number | null }; inboxes: Box[]; pool: { state: string; cat: string; n: number }[]; requests: Request[]; databaseOld: boolean }
const ERR: Record<string, string> = {
  nothing_read: 'I could not read any rows from that file. Use the file exactly as the provider gave it to you.',
  no_key: 'The key that locks inbox passwords is missing in Vercel. Add it and redeploy first; the key list has the steps.',
  login_failed: 'The mail server refused the username or password.',
  send_failed: 'The mail server did not answer or did not accept it.',
  inbox_locked: 'This password was saved while a different lock key was set. Add the inbox again.',
  no_match: 'Nobody runs that business in that state, or their setup is not finished.',
  already_credited: 'This one was already credited.',
};
const errText = (e: string) => ERR[e] ?? deskError(e);

/** The site owner's page: what is switched on, the sending inboxes, the company list and enquiries that wait. */
export default function Admin() {
  const auth = useAuth();
  const { desk, state: at } = useDesk();
  const [v, setV] = useState<View | null>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    const r = await admin.get(await auth.token());
    if (r.ok) { setV(r.j as unknown as View); setErr(''); } else setErr(errText(String(r.j.error || 'failed')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.session?.user.id]);
  useEffect(() => { if (desk?.admin) void load(); }, [desk?.admin, load]);

  if (at === 'loading') return <Panel><Loading label="Loading" rows={4} /></Panel>;
  if (!desk?.admin) return <div className="panel p-7"><NotFoundBody /></div>;
  const post = async (op: Parameters<typeof admin.post>[1], body: unknown, ok: string) => {
    setMsg('Working…');
    const r = await admin.post(await auth.token(), op, body);
    setMsg(r.ok ? ok : errText(r.error));
    if (r.ok) void load();
    return r;
  };
  const groups = [...new Set((v?.checks ?? []).map((c) => c.group))];
  return (
    <>
      <PageHead title="Admin">Only you see this page. It shows which keys work, never the keys themselves.</PageHead>
      {err && <Notice tone="bad" title="This page didn't load">{err} <button className="link font-bold" onClick={() => void load()}>Try again</button></Notice>}
      {!v && !err && <Panel><Loading label="Checking every key" rows={5} /></Panel>}
      {msg && <p className="m-0 font-bold" role="status">{msg}</p>}
      {v && (
        <>
          <Panel title="What is switched on" aside={<button className="btn" onClick={() => { setV(null); void load(); }}>Check again</button>}>
            <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
              {groups.map((g) => (
                <div key={g}>
                  <h3>{g}</h3>
                  <ul className="rule m-0 mt-1 list-none p-0">
                    {v.checks.filter((c) => c.group === g).map((c) => (
                      <li key={c.id} className="flex gap-3 py-3">
                        {c.ok ? <Tick size={20} strokeWidth={3} className="mt-0.5 shrink-0 text-purple-text" aria-label="On" /> : <X size={20} className="mt-0.5 shrink-0 text-muted" aria-label="Off" />}
                        <div className="min-w-0"><div className="font-bold">{c.label}</div><p className="m-0 text-muted">{c.detail}</p>{!c.ok && c.vars.length > 0 && <p className="m-0 mt-1 break-words text-sm">Missing in Vercel: {c.vars.map((x) => <code key={x} className="mr-2 inline-block rounded bg-surface-2 px-1.5">{x}</code>)}</p>}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <RandomSecret />
            <p className="m-0 mt-5 border-t border-line pt-4 text-muted tabular">{v.counts.users ?? 0} users, {v.counts.copies ?? 0} businesses running, {v.counts.clients ?? 0} live clients.</p>
          </Panel>
          <Inboxes v={v} post={post} />
          <Pool v={v} post={post} />
          <Requests list={v.requests} post={post} />
        </>
      )}
    </>
  );
}
type Post = (op: 'admin-inboxes' | 'admin-inbox' | 'admin-pool' | 'admin-request', body: unknown, ok: string) => Promise<{ ok: boolean; j?: Record<string, any> }>;

/** Two of the settings are secrets you make up. This makes a strong one in the browser; it is not saved or sent anywhere. */
function RandomSecret() {
  const [s, setS] = useState('');
  const [done, setDone] = useState('');
  return (
    <div className="mt-5 border-t border-line pt-4">
      <h3>Make a random secret</h3>
      <p className="m-0 mt-1 max-w-[70ch] text-muted">Two settings need a long random secret. Make a different one for each and paste it into Vercel. It is made in your browser and not saved here.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button className="btn" onClick={() => { setS(btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))); setDone(''); }}>{s ? 'Make another' : 'Make one'}</button>
        {s && <><code className="min-w-0 break-all rounded bg-surface-2 px-2 py-1">{s}</code><button className="btn" onClick={() => void copyText(s, setDone)}>Copy</button></>}
        {done && <span role="status">{done}</span>}
      </div>
    </div>
  );
}

function Inboxes({ v, post }: { v: View; post: Post }) {
  const [csv, setCsv] = useState('');
  const [name, setName] = useState('');
  const [days, setDays] = useState(v.warmupDays);
  const [problems, setProblems] = useState<string[]>([]);
  const [sure, setSure] = useState('');
  return (
    <Panel title="Sending inboxes" hint="These send the first emails to companies. Buy them at an inbox provider, download its file, and add it here. Each business gets one when it is paid for.">
      <form className="flex flex-wrap items-end gap-3" onSubmit={async (e) => {
        e.preventDefault();
        const r = await post('admin-inboxes', { csv, warmDays: days }, 'Inboxes added.');
        setProblems((r.j?.problems as string[]) ?? []);
        if (r.ok) { setCsv(''); setName(''); }
      }}>
        <label className="btn"><input type="file" accept=".csv,text/csv" className="sr-only" onChange={async (e) => { const file = e.target.files?.[0]; if (file) { setCsv(await file.text()); setName(file.name); } }} />{name || 'Choose the CSV file'}</label>
        <Label text="Days until they may send"><input className="field w-40 tabular" type="number" min={0} max={60} value={days} onChange={(e) => setDays(Number(e.target.value))} /></Label>
        <button className="btn btn-primary" disabled={!csv}>Add these inboxes</button>
      </form>
      <p className="m-0 mt-2 max-w-[70ch] text-sm text-muted">A new inbox needs about {v.warmupDays} days of warm-up first, or its email lands in spam. Use 0 only if the provider has already warmed them up. After that, each one starts at 5 emails a day and works up to 30.</p>
      {problems.length > 0 && <ul className="m-0 mt-3 list-disc pl-5">{problems.slice(0, 8).map((p) => <li key={p}>{p}</li>)}</ul>}
      {v.inboxes.length === 0 ? <p className="m-0 mt-5 border-t border-line pt-4 text-muted">No inboxes yet.</p> : (
        <ul className="rule m-0 mt-5 list-none border-t border-line p-0">
          {v.inboxes.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <span className="min-w-0 flex-1 basis-56"><span className="block truncate font-bold">{b.email}</span><span className="block text-sm text-muted">{b.status === 'warming' ? `Warming up until ${day(b.readyAt)}` : b.status === 'ready' ? 'Ready' : b.status === 'paused' ? 'Paused' : 'Not working'}, {b.inUse ? 'in use' : 'free'}, up to {b.dailyLimit} a day now{b.lastSent ? `, last sent ${dayTime(b.lastSent)}` : ''}{b.note ? `. ${b.note}` : ''}</span></span>
              <span className="flex flex-wrap gap-2">
                <button className="btn" onClick={() => void post('admin-inbox', { id: b.id, do: 'check' }, `${b.email} works.`)}>Check</button>
                <button className="btn" onClick={() => void post('admin-inbox', { id: b.id, do: 'test' }, `A test email is on its way to you from ${b.email}.`)}>Send me a test</button>
                <button className="btn" onClick={() => void post('admin-inbox', { id: b.id, do: b.status === 'paused' || b.status === 'failed' ? 'resume' : 'pause' }, 'Saved.')}>{b.status === 'paused' || b.status === 'failed' ? 'Turn on' : 'Pause'}</button>
                {sure === b.id ? <button className="btn btn-danger" onClick={() => void post('admin-inbox', { id: b.id, do: 'remove' }, 'Removed.')}>Yes, remove</button> : <button className="btn btn-quiet" onClick={() => setSure(b.id)}>Remove</button>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Pool({ v, post }: { v: View; post: Post }) {
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [states, setStates] = useState<string[]>([]);
  const [at, setAt] = useState<{ done: number; all: number } | null>(null);
  const rows = useMemo(() => (text ? parsePoolCsv(text) : []), [text]);
  const inFile = useMemo(() => { const m = new Map<string, number>(); for (const r of rows) m.set(r[4], (m.get(r[4]) ?? 0) + 1); return [...m].sort((a, b) => a[0].localeCompare(b[0])); }, [rows]);
  const loaded = useMemo(() => { const m = new Map<string, number>(); for (const p of v.pool) m.set(p.state, (m.get(p.state) ?? 0) + Number(p.n)); return [...m].sort((a, b) => a[0].localeCompare(b[0])); }, [v.pool]);
  const total = loaded.reduce((a, [, n]) => a + n, 0);
  const pick = rows.filter((r) => states.includes(r[4]));
  const go = async () => {
    setAt({ done: 0, all: pick.length });
    for (let i = 0; i < pick.length; i += POOL_BATCH) {
      const r = await post('admin-pool', { rows: pick.slice(i, i + POOL_BATCH) }, i + POOL_BATCH >= pick.length ? 'The companies are loaded.' : 'Loading…');
      if (!r.ok) break;
      setAt({ done: Math.min(pick.length, i + POOL_BATCH), all: pick.length });
    }
    setAt(null);
  };
  return (
    <Panel title="Company list" hint="The companies your users' businesses can write to. Load the states you are ready for. Loading a file again updates it.">
      <p className="m-0 tabular">{total ? `${total.toLocaleString('en-US')} companies loaded in ${loaded.length} ${loaded.length === 1 ? 'state' : 'states'}: ${loaded.map(([s, n]) => `${s} ${n.toLocaleString('en-US')}`).join(', ')}.` : 'No companies loaded yet, so the AI has nobody to write to.'}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="btn"><input type="file" accept=".csv,text/csv" className="sr-only" onChange={async (e) => { const file = e.target.files?.[0]; if (file) { setText(await file.text()); setName(file.name); setStates([]); } }} />{name || 'Choose the company file'}</label>
        {name && <span className="text-muted tabular">{rows.length.toLocaleString('en-US')} companies in this file</span>}
      </div>
      {inFile.length > 0 && (
        <>
          <fieldset className="m-0 mt-4 border-0 p-0">
            <legend className="mb-2 p-0 font-semibold">States to load</legend>
            <div className="mb-2 flex gap-4"><button type="button" className="link" onClick={() => setStates(inFile.map(([s]) => s))}>All of them</button><button type="button" className="link" onClick={() => setStates([])}>None</button></div>
            <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3 lg:grid-cols-4">
              {inFile.map(([s, n]) => <label key={s} className="flex min-h-[36px] items-center gap-2.5"><input type="checkbox" checked={states.includes(s)} onChange={() => setStates(states.includes(s) ? states.filter((x) => x !== s) : [...states, s])} /><span className="truncate">{US_STATES[s]} <span className="text-muted tabular">{n.toLocaleString('en-US')}</span></span></label>)}
            </div>
          </fieldset>
          <button className="btn btn-primary mt-4" disabled={!pick.length || !!at} onClick={() => void go()}>{at ? `Loading ${at.done.toLocaleString('en-US')} of ${at.all.toLocaleString('en-US')}…` : `Load ${pick.length.toLocaleString('en-US')} companies`}</button>
          <p className="m-0 mt-2 text-sm text-muted">Keep this page open until it finishes. 100,000 companies take up about 40 MB of the 500 MB in Supabase's free plan.</p>
        </>
      )}
    </Panel>
  );
}

function Requests({ list, post }: { list: Request[]; post: Post }) {
  return (
    <Panel title="Enquiries waiting for you" hint="Shop owners nobody has yet, and enquiries a user reported as not real.">
      {list.length === 0 ? <p className="m-0 text-muted">None right now.</p> : (
        <ul className="rule m-0 list-none p-0">
          {list.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
              <div className="min-w-0 flex-1 basis-72">
                <h3>{r.business}</h3>
                <p className="m-0 text-muted">{[r.contact, r.phone, r.email, r.area, r.state, getBusiness(r.bizId)?.name, day(r.at), r.ad ? 'from an ad' : ''].filter(Boolean).join(', ')}</p>
                {r.message && <p className="m-0 mt-1 whitespace-pre-wrap">{r.message}</p>}
                {r.report && <p className="m-0 mt-1 font-bold">Reported: {r.report}</p>}
              </div>
              <span className="flex flex-wrap gap-2">
                {r.assigned ? (
                  <><button className="btn btn-primary" onClick={() => void post('admin-request', { id: r.id, do: 'credit' }, 'Credited on their next bill.')}>Give back ${r.price.toFixed(2)}</button><button className="btn" onClick={() => void post('admin-request', { id: r.id, do: 'keep' }, 'Kept as it is.')}>It was real</button></>
                ) : (
                  <><button className="btn btn-primary" onClick={() => void post('admin-request', { id: r.id, do: 'pass' }, 'Passed on.')}>Pass to a user</button><button className="btn" onClick={() => void post('admin-request', { id: r.id, do: 'close' }, 'Closed.')}>Close</button></>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
