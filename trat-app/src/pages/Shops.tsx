import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { useApp } from '../lib/store';
import { useAuth } from '../lib/authctx';
import { AgentError, outreachStatus, plainAgentError, textbackTest, type OutreachStatus } from '../lib/agent';
import { addNote, addShop, cleanShops, removeShop, setEmail, setOutreach, setSetup, setStage, stageCounts, STAGE_LABEL, STAGES, type Shop, type Stage } from '../lib/shops';
import { defaultGreeting, parseShop, SHOP_FIELDS, type ShopSetup } from '../lib/shopSetup';
import { MCR_ID, useShopsHome } from '../lib/useShopsHome';
import { ShopFinder } from '../components/ShopFinder';
import { SenderForm, ShopEmails } from '../components/Outreach';
import { BookingSetup } from '../components/BookingSetup';
import type { Outreach, Sender } from '../lib/outreach';

export { MCR_ID };
const nowIso = () => new Date().toISOString();
const day = (iso: string) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');

/** Every shop an operator works with, from first call to live, plus each shop's setup and the text-back test. */
export default function Shops() {
  const { state, patchWork, set } = useApp();
  const auth = useAuth();
  const home = useShopsHome();
  const [mail, setMail] = useState<OutreachStatus | null>(null);
  const signedIn = auth.enabled && !!auth.session;
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    void auth.token().then(outreachStatus).then((r) => { if (live && !('error' in r)) setMail(r); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn]);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<Stage | 'all'>('all');
  const active = home.id;
  const shops = useMemo(() => cleanShops(state.work[active]?.shops), [state.work, active]);
  const counts = stageCounts(shops);
  const change = (fn: (s: Shop[]) => Shop[]) => active && patchWork(active, (w) => ({ ...w, shops: fn(cleanShops(w.shops)) }));

  if (!active) {
    return (
      <div className="glass p-8" role="status">
        <h1 className="text-3xl">Shops</h1>
        <p className="mt-2 max-w-prose text-muted">
          {home.failed ? 'Your account is still holding three businesses from the old setup, so there is no room for your shop list. Remove one under Businesses and come back.' : 'Getting your shop list ready…'}
        </p>
        {home.failed && <Link to="/businesses" className="btn btn-primary mt-5">Go to Businesses</Link>}
      </div>
    );
  }

  const shown = filter === 'all' ? shops : shops.filter((s) => s.stage === filter);
  const current = shops.find((s) => s.id === open);

  return (
    <div className="flex flex-col gap-4">
      <header className="glass p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[clamp(26px,3vw,38px)] leading-tight">Shops</h1>
            <p className="mt-1 text-muted">The shops you're talking to, from first call to live. Only you contact them.</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filter by stage">
          <button className={`btn ${filter === 'all' ? 'pill-on' : ''}`} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All {shops.length}</button>
          {STAGES.map((s) => (
            <button key={s} className={`btn ${filter === s ? 'pill-on' : ''}`} aria-pressed={filter === s} onClick={() => setFilter(s)}>{STAGE_LABEL[s]} {counts[s]}</button>
          ))}
        </div>
      </header>

      <SenderForm key={state.sender.booking} sender={state.sender} onSave={(sender) => set({ sender })} />
      <BookingSetup onLink={(booking) => { if (!state.sender.booking) set({ sender: { ...state.sender, booking } }); }} />

      <ShopFinder onAdd={(p, trade) => {
        const why = p.fit !== undefined ? ` Fit ${p.fit}: ${(p.why ?? []).join(' ')}` : '';
        const r = addShop(shops, { name: p.name, trade, phone: p.phone, website: p.website, note: `Found on Google Maps.${why}` }, nowIso());
        if ('error' in r) return r.error === 'duplicate' ? 'Already on your list.' : 'Your list is full.';
        change(() => r.shops);
        return 'Added. It is in To contact below.';
      }} />

      <AddShop onAdd={(input) => {
        const r = addShop(shops, input, nowIso());
        if ('error' in r) return r.error;
        change(() => r.shops);
        return null;
      }} />

      {shown.length === 0 ? (
        <p className="glass p-6 text-muted">{shops.length ? 'No shops at this stage.' : 'No shops yet. Add the first one above.'}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {shown.map((s) => (
            <li key={s.id} className="glass flex flex-wrap items-center justify-between gap-3 p-4">
              <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id}>
                <span className="block truncate font-bold">{s.name}</span>
                <span className="block truncate text-sm text-muted">{[s.trade, s.phone, s.source === 'lead' ? 'Asked $TRAT for help' : '', `Added ${day(s.at)}`].filter(Boolean).join(' · ')}</span>
              </button>
              <label className="text-sm">
                <span className="sr-only">Stage for {s.name}</span>
                <select className="field" value={s.stage} onChange={(e) => change((list) => setStage(list, s.id, e.target.value as Stage, nowIso()))}>
                  {STAGES.map((st) => <option key={st} value={st}>{STAGE_LABEL[st]}</option>)}
                </select>
              </label>
            </li>
          ))}
        </ul>
      )}

      {current && (
        <ShopPanel
          key={current.id}
          shop={current}
          onNote={(t) => change((l) => addNote(l, current.id, t, nowIso()))}
          onSetup={(setup) => change((l) => setSetup(l, current.id, setup))}
          sender={state.sender}
          mail={mail}
          onEmail={(e) => change((l) => setEmail(l, current.id, e))}
          onOutreach={(o) => change((l) => setOutreach(l, current.id, o))}
          onStage={(st) => change((l) => setStage(l, current.id, st, nowIso()))}
          onRemove={() => { change((l) => removeShop(l, current.id)); setOpen(null); }}
        />
      )}
    </div>
  );
}

function AddShop({ onAdd }: { onAdd: (i: { name: string; trade: string; phone: string; website: string; note: string }) => string | null }) {
  const [f, setF] = useState({ name: '', trade: '', phone: '', website: '', note: '' });
  const [msg, setMsg] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <form
      className="glass grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-5"
      aria-label="Add a shop"
      onSubmit={(e) => {
        e.preventDefault();
        const err = onAdd(f);
        if (err === 'name_required') return setMsg('Add the shop\'s name.');
        if (err === 'duplicate') return setMsg('That shop is already on your list.');
        if (err === 'full') return setMsg('Your list is full. Remove shops marked Not now to make room.');
        setF({ name: '', trade: '', phone: '', website: '', note: '' });
        setMsg('Added.');
      }}
    >
      <label className="text-sm"><span className="mb-1 block font-semibold">Shop name</span><input className="field w-full" value={f.name} onChange={set('name')} maxLength={80} /></label>
      <label className="text-sm"><span className="mb-1 block font-semibold">Trade</span><input className="field w-full" value={f.trade} onChange={set('trade')} maxLength={60} placeholder="HVAC, plumbing…" /></label>
      <label className="text-sm"><span className="mb-1 block font-semibold">Phone</span><input className="field w-full" value={f.phone} onChange={set('phone')} maxLength={30} inputMode="tel" /></label>
      <label className="text-sm"><span className="mb-1 block font-semibold">Website</span><input className="field w-full" value={f.website} onChange={set('website')} maxLength={200} /></label>
      <div className="flex items-end gap-2">
        <button className="btn btn-primary w-full"><Plus size={16} aria-hidden /> Add shop</button>
      </div>
      <p className="m-0 text-sm text-muted sm:col-span-2 lg:col-span-5" role="status">{msg || 'Use only what you can see on the shop\'s public pages. Check the Do Not Call list before you call.'}</p>
    </form>
  );
}

function ShopPanel({ shop, onNote, onSetup, onRemove, sender, mail, onEmail, onOutreach, onStage }: { shop: Shop; onNote: (t: string) => void; onSetup: (s: ShopSetup) => void; onRemove: () => void; sender: Sender; mail: OutreachStatus | null; onEmail: (e: string) => void; onOutreach: (o: Outreach) => void; onStage: (s: Stage) => void }) {
  const [note, setNote] = useState('');
  const [setup, setLocal] = useState<ShopSetup>(() => ({ ...shop.setup, greeting: shop.setup.greeting || defaultGreeting(shop.setup.name || shop.name) }));
  const [saved, setSaved] = useState('');
  const [sure, setSure] = useState(false);
  const { missing } = parseShop(setup);
  return (
    <section className="glass flex flex-col gap-6 p-6" aria-label={`${shop.name} details`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl">{shop.name}</h2>
          <p className="m-0 text-sm text-muted">
            {STAGE_LABEL[shop.stage]}
            {shop.website && <> · <a href={shop.website} target="_blank" rel="noopener noreferrer" className="underline">Website</a></>}
          </p>
        </div>
        {sure ? (
          <span className="flex items-center gap-2"><button className="btn" onClick={onRemove}>Yes, remove</button><button className="btn" onClick={() => setSure(false)}>Cancel</button></span>
        ) : (
          <button className="btn" onClick={() => setSure(true)}><Trash2 size={16} aria-hidden /> Remove</button>
        )}
      </div>

      <div>
        <h3 className="text-lg">Notes</h3>
        <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); onNote(note); setNote(''); }}>
          <input aria-label="Add a note" className="field flex-1" value={note} onChange={(e) => setNote(e.target.value)} maxLength={600} placeholder="Called, left a voicemail…" />
          <button className="btn" disabled={!note.trim()}>Add</button>
        </form>
        <ul className="m-0 mt-3 flex list-none flex-col gap-1 p-0 text-sm">
          {shop.notes.map((n, i) => <li key={i}><span className="text-faint">{day(n.at)}</span> {n.text}</li>)}
        </ul>
      </div>

      <ShopEmails shop={shop} sender={sender} status={mail} onEmail={onEmail} onOutreach={onOutreach} onStage={onStage} />

      <div>
        <h3 className="text-lg">Shop setup</h3>
        <p className="m-0 mt-1 text-sm text-muted">Fill this in with the owner. The text assistant uses only these facts, and never gives a price unless one is listed.</p>
        <form
          className="mt-3 grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => { e.preventDefault(); onSetup(setup); setSaved('Saved.'); }}
        >
          {SHOP_FIELDS.map((f) => (
            <label key={f.key} className={`text-sm ${f.max > 200 ? 'sm:col-span-2' : ''}`}>
              <span className="mb-1 block font-semibold">{f.label}{f.required ? '' : ' (optional)'}</span>
              {f.max > 200 ? (
                <textarea className="field min-h-20 w-full" value={setup[f.key]} maxLength={f.max} placeholder={f.hint} onChange={(e) => { setLocal({ ...setup, [f.key]: e.target.value }); setSaved(''); }} />
              ) : (
                <input className="field w-full" value={setup[f.key]} maxLength={f.max} placeholder={f.hint} onChange={(e) => { setLocal({ ...setup, [f.key]: e.target.value }); setSaved(''); }} />
              )}
            </label>
          ))}
          <div className="flex items-center gap-3 sm:col-span-2">
            <button className="btn btn-primary">Save setup</button>
            <span className="text-sm text-muted" role="status">{saved || (missing.length ? `Still needed: ${missing.map((k) => SHOP_FIELDS.find((f) => f.key === k)?.label).join(', ')}.` : 'Ready for the text-back test.')}</span>
          </div>
        </form>
      </div>

      <TextbackTest setup={setup} />
    </section>
  );
}

type Line = { role: 'user' | 'agent'; text: string };

/** Plays a missed caller against the shop's setup. Nothing is sent to anyone. */
function TextbackTest({ setup }: { setup: ShopSetup }) {
  const auth = useAuth();
  const signInReady = auth.enabled && !!auth.session;
  const [lines, setLines] = useState<Line[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [alert, setAlert] = useState<{ urgent: boolean; summary: string } | null>(null);
  const { missing } = parseShop(setup);
  const greeting = setup.greeting || defaultGreeting(setup.name);
  const thread: Line[] = [{ role: 'agent', text: greeting }, ...lines];
  const send = async () => {
    const text = msg.trim();
    if (!text || busy) return;
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const r = await textbackTest(await auth.token(), setup, thread, text);
      setLines((l) => [...l, { role: 'user', text }, { role: 'agent', text: r.reply }]);
      if (r.alert) setAlert(r.alert);
    } catch (e) {
      setLines((l) => [...l, { role: 'user', text }]);
      setErr(plainAgentError(e instanceof AgentError ? e.code : 'failed'));
    }
    setBusy(false);
  };
  return (
    <div>
      <h3 className="flex items-center gap-2 text-lg"><MessageSquare size={18} aria-hidden /> Text-back test</h3>
      <p className="m-0 mt-1 text-sm text-muted">Play a caller the shop missed. This is a test: nothing is texted to anyone.</p>
      {!signInReady && (
        <p className="m-0 mt-2 text-sm font-semibold" role="status">
          {auth.enabled ? 'Sign in to run the test.' : 'The test needs sign-in, and sign-in is not set up on this site yet. Until then the AI stays off, so nothing will answer.'}
        </p>
      )}
      {signInReady && missing.length > 0 && (
        <p className="m-0 mt-2 text-sm font-semibold" role="status">
          Fill in {missing.map((k) => SHOP_FIELDS.find((f) => f.key === k)?.label ?? k).join(', ')} in the shop setup above and save it, so the answers use this shop's real details.
        </p>
      )}
      <ol className="m-0 mt-3 flex list-none flex-col gap-2 rounded-2xl border border-line p-3" aria-live="polite">
        {thread.map((l, i) => (
          <li key={i} className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${l.role === 'agent' ? 'self-start bg-[var(--fill)]' : 'self-end bg-[var(--pill-bg)]'}`}>
            <span className="sr-only">{l.role === 'agent' ? 'Shop: ' : 'Caller: '}</span>{l.text}
          </li>
        ))}
        {busy && <li className="self-start text-sm text-muted">Typing…</li>}
      </ol>
      {alert && (
        <p className={`m-0 mt-2 flex items-start gap-2 text-sm ${alert.urgent ? 'text-[var(--danger,#f87171)]' : 'text-muted'}`}>
          <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" /> Owner alert{alert.urgent ? ' (urgent)' : ''}: {alert.summary}
        </p>
      )}
      {err && <p className="m-0 mt-2 text-sm" role="alert">{err}</p>}
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input aria-label="Text as the caller" className="field flex-1" value={msg} maxLength={600} onChange={(e) => setMsg(e.target.value)} placeholder="My AC stopped working and it's 90 degrees…" />
        <button className="btn btn-primary" disabled={busy || !msg.trim() || !signInReady}>Send</button>
        {lines.length > 0 && <button type="button" className="btn" onClick={() => { setLines([]); setAlert(null); setErr(''); }}>Start over</button>}
      </form>
    </div>
  );
}
