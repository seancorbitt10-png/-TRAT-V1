import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { useApp } from '../lib/store';
import { useAuth } from '../lib/authctx';
import { outreachStatus, type OutreachStatus } from '../lib/agent';
import { addNote, addShop, cleanShops, removeShop, setEmail, setOutreach, setStage, stageCounts, STAGE_LABEL, STAGES, type Shop, type Stage } from '../lib/shops';
import { pickCopy, useCopies } from '../lib/copies';
import { DESK_PROFILES } from '../lib/desk';
import { ShopFinder } from '../components/ShopFinder';
import { SenderForm, ShopEmails } from '../components/Outreach';
import { BookingSetup } from '../components/BookingSetup';
import type { Outreach, Sender } from '../lib/outreach';

export const MCR_ID = 'missed-call-recovery';
const nowIso = () => new Date().toISOString();
const day = (iso: string) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');

/** The companies an operator is pitching for one business copy, from first email to client. */
export default function Prospects() {
  const { state, patchWork, set } = useApp();
  const auth = useAuth();
  const copies = useCopies();
  const [params, setParams] = useSearchParams();
  const active = pickCopy(copies, params.get('copy'));
  const inst = state.started[active];
  const profile = inst ? DESK_PROFILES[inst.bizId] : undefined;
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
  const shops = useMemo(() => cleanShops(state.work[active]?.shops), [state.work, active]);
  const counts = stageCounts(shops);
  const change = (fn: (s: Shop[]) => Shop[]) => active && patchWork(active, (w) => ({ ...w, shops: fn(cleanShops(w.shops)) }));

  if (!active || !profile) {
    return (
      <div className="glass p-8" role="status">
        <h1 className="text-3xl">Prospects</h1>
        <p className="mt-2 max-w-prose text-muted">Start a business first. Your prospect list belongs to each business you run, so the AI knows what it is offering.</p>
        <Link to="/businesses" className="btn btn-primary mt-5">See the businesses</Link>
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
            <h1 className="text-[clamp(26px,3vw,38px)] leading-tight">Prospects</h1>
            <p className="mt-1 text-muted">Every {profile.client} you're pitching, from first email to client.</p>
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
        <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filter by stage">
          <button className={`btn ${filter === 'all' ? 'pill-on' : ''}`} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All {shops.length}</button>
          {STAGES.map((s) => (
            <button key={s} className={`btn ${filter === s ? 'pill-on' : ''}`} aria-pressed={filter === s} onClick={() => setFilter(s)}>{STAGE_LABEL[s]} {counts[s]}</button>
          ))}
        </div>
      </header>

      <SenderForm key={state.sender.booking + state.sender.payment + state.sender.signup} sender={state.sender} onSave={(sender: Sender) => set({ sender })} />
      <BookingSetup onLink={(booking) => { if (!state.sender.booking) set({ sender: { ...state.sender, booking } }); }} />

      <ShopFinder key={active} bizId={inst.bizId} searches={profile.searches} onAdd={(p, trade) => {
        const why = p.fit !== undefined ? ` Fit ${p.fit}: ${(p.why ?? []).join(' ')}` : '';
        const r = addShop(shops, { name: p.name, trade, phone: p.phone, website: p.website, note: `Found on Google Maps.${why}` }, nowIso());
        if ('error' in r) return r.error === 'duplicate' ? 'Already on your list.' : 'Your list is full.';
        change(() => r.shops);
        return 'Added. It is in To contact below.';
      }} />

      <AddProspect kind={profile.client} onAdd={(input) => {
        const r = addShop(shops, input, nowIso());
        if ('error' in r) return r.error;
        change(() => r.shops);
        return null;
      }} />

      {shown.length === 0 ? (
        <p className="glass p-6 text-muted">{shops.length ? 'Nobody at this stage.' : 'No prospects yet. Search above or add one by hand.'}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {shown.map((s) => (
            <li key={s.id} className="glass flex flex-wrap items-center justify-between gap-3 p-4">
              <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id}>
                <span className="block truncate font-bold">{s.name}</span>
                <span className="block truncate text-sm text-muted">{[s.trade, s.phone, s.outreach?.queued ? 'Emails scheduled' : '', `Added ${day(s.at)}`].filter(Boolean).join(' · ')}</span>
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
        <ProspectPanel
          key={current.id}
          shop={current}
          bizId={inst.bizId}
          onNote={(t) => change((l) => addNote(l, current.id, t, nowIso()))}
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

function AddProspect({ kind, onAdd }: { kind: string; onAdd: (i: { name: string; trade: string; phone: string; website: string; note: string }) => string | null }) {
  const [f, setF] = useState({ name: '', trade: '', phone: '', website: '', note: '' });
  const [msg, setMsg] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <form
      className="glass grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-5"
      aria-label="Add a prospect"
      onSubmit={(e) => {
        e.preventDefault();
        const err = onAdd(f);
        if (err === 'name_required') return setMsg('Add the business name.');
        if (err === 'duplicate') return setMsg('That business is already on your list.');
        if (err === 'full') return setMsg('Your list is full. Remove prospects marked Not now to make room.');
        setF({ name: '', trade: '', phone: '', website: '', note: '' });
        setMsg('Added.');
      }}
    >
      <label className="text-sm"><span className="mb-1 block font-semibold">Business name</span><input className="field w-full" value={f.name} onChange={set('name')} maxLength={80} /></label>
      <label className="text-sm"><span className="mb-1 block font-semibold">Kind of business</span><input className="field w-full" value={f.trade} onChange={set('trade')} maxLength={60} placeholder={kind} /></label>
      <label className="text-sm"><span className="mb-1 block font-semibold">Phone</span><input className="field w-full" value={f.phone} onChange={set('phone')} maxLength={30} inputMode="tel" /></label>
      <label className="text-sm"><span className="mb-1 block font-semibold">Website</span><input className="field w-full" value={f.website} onChange={set('website')} maxLength={200} /></label>
      <div className="flex items-end gap-2">
        <button className="btn btn-primary w-full"><Plus size={16} aria-hidden /> Add</button>
      </div>
      <p className="m-0 text-sm text-muted sm:col-span-2 lg:col-span-5" role="status">{msg || 'Use only what you can see on the business\'s public pages, and only business email addresses.'}</p>
    </form>
  );
}

function ProspectPanel({ shop, bizId, onNote, onRemove, sender, mail, onEmail, onOutreach, onStage }: { shop: Shop; bizId: string; onNote: (t: string) => void; onRemove: () => void; sender: Sender; mail: OutreachStatus | null; onEmail: (e: string) => void; onOutreach: (o: Outreach) => void; onStage: (s: Stage) => void }) {
  const [note, setNote] = useState('');
  const [sure, setSure] = useState(false);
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
          <input aria-label="Add a note" className="field flex-1" value={note} onChange={(e) => setNote(e.target.value)} maxLength={600} placeholder="Owner's name, what they use now…" />
          <button className="btn" disabled={!note.trim()}>Add</button>
        </form>
        <ul className="m-0 mt-3 flex list-none flex-col gap-1 p-0 text-sm">
          {shop.notes.map((n, i) => <li key={i}><span className="text-faint">{day(n.at)}</span> {n.text}</li>)}
        </ul>
      </div>

      <ShopEmails shop={shop} sender={sender} status={mail} onEmail={onEmail} onOutreach={onOutreach} onStage={onStage} bizId={bizId} />
    </section>
  );
}
