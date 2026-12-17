import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Inbox, Plus } from 'lucide-react';
import { useApp } from '../lib/store';
import { useAuth } from '../lib/authctx';
import { getLeads, type Lead } from '../lib/leads';
import { addShop, cleanShops } from '../lib/shops';
import { MCR_ID } from './Shops';

const ERR: Record<string, string> = {
  not_configured: 'Lead supply turns on once sign-in and the database are set up for $TRAT.',
  sign_in_required: 'Please sign in again to see your leads.',
  network: "I couldn't reach the server. Check your connection and try again.",
};

/** Shops that asked $TRAT for missed-call help and were passed to this person. */
export default function Leads() {
  const auth = useAuth();
  const { state, patchWork } = useApp();
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [err, setErr] = useState('');
  const [added, setAdded] = useState<Record<string, string>>({});
  const copy = Object.entries(state.started).find(([, i]) => i.bizId === MCR_ID)?.[0];

  useEffect(() => {
    if (!auth.enabled) return setErr(ERR.not_configured);
    if (!auth.session) return;
    void auth.token().then(getLeads).then((r) => ('leads' in r ? setLeads(r.leads) : setErr(ERR[r.error] ?? "Your leads didn't load. Try again later.")));
  }, [auth.enabled, auth.session]);

  const take = (l: Lead) => {
    if (!copy) return;
    patchWork(copy, (w) => {
      const r = addShop(cleanShops(w.shops), { name: l.business_name, trade: l.trade, phone: l.phone, note: `Asked $TRAT for help on ${new Date(l.created_at).toLocaleDateString()}. Contact: ${l.contact_name}${l.email ? ', ' + l.email : ''}. ${l.message}`, source: 'lead' }, new Date().toISOString());
      setAdded((a) => ({ ...a, [l.id]: 'error' in r ? (r.error === 'duplicate' ? 'Already on your list.' : 'Your list is full.') : 'Added to your shops.' }));
      return 'error' in r ? w : { ...w, shops: r.shops };
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <header className="glass p-6 sm:p-8">
        <h1 className="flex items-center gap-3 text-[clamp(26px,3vw,38px)] leading-tight"><Inbox size={30} aria-hidden /> Leads</h1>
        <p className="mt-1 max-w-[64ch] text-muted">Shops that asked $TRAT for missed-call help and were passed to you. They asked to be contacted, so call them first. Shops ask on the public <Link to="/for-shops" className="underline">For shops</Link> page.</p>
      </header>
      {err && <p className="glass p-6 text-muted" role="status">{err}</p>}
      {!err && leads === null && <p className="glass p-6 text-muted" role="status">Loading…</p>}
      {leads && leads.length === 0 && <p className="glass p-6 text-muted">No leads yet. When a shop near you asks for help, $TRAT passes it to you here.</p>}
      {leads && leads.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {leads.map((l) => (
            <li key={l.id} className="glass flex flex-wrap items-start justify-between gap-3 p-5">
              <div className="min-w-0 flex-1">
                <div className="font-bold">{l.business_name}</div>
                <div className="text-sm text-muted">{[l.trade, l.area, l.contact_name, l.phone, l.email].filter(Boolean).join(' · ')}</div>
                {l.message && <p className="m-0 mt-2 whitespace-pre-wrap text-sm">{l.message}</p>}
                <p className="m-0 mt-1 text-xs text-faint">Asked {new Date(l.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</p>
              </div>
              {copy ? (
                <div className="flex flex-col items-end gap-1">
                  <button className="btn" onClick={() => take(l)} disabled={!!added[l.id]}><Plus size={16} aria-hidden /> Add to my shops</button>
                  {added[l.id] && <span className="text-xs text-muted" role="status">{added[l.id]}</span>}
                </div>
              ) : (
                <Link to={`/businesses/${MCR_ID}`} className="btn">Start missed-call recovery first</Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
