import { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { useAuth } from '../lib/authctx';
import { prospectsEnabled, searchProspects, type Prospect, type ProspectResult } from '../lib/agent';

const ERR: Record<string, string> = {
  daily_limit: "You've used today's allowance. Try again tomorrow.",
  monthly_limit: "This month's searches for your businesses are used up. They reset on the 1st.",
  sign_in_required: 'Please sign in again to search.',
  sign_in_not_configured: 'Searching turns on once sign-in is set up for this site.',
  user_paused: 'Your kill switch is on. Turn it off in Settings to search.',
  paused: 'Searching is paused right now.',
  source_error: "Google's listings didn't answer. Try again in a minute.",
  limit_check_failed: "I couldn't check today's allowance, so I didn't search. Try again in a minute.",
  network: "I couldn't reach the server. Check your connection and try again.",
};

const TRADES = ['HVAC', 'Plumbing', 'Electrician', 'Roofing', 'Garage door repair', 'Pest control', 'Water damage restoration', 'Appliance repair'];

/**
 * Finds local businesses on Google Maps for one of the operator's businesses. Companies another operator of the same
 * business is already working are marked and can't be added. Off until the site has a Google Places key.
 */
export function ShopFinder({ onAdd, bizId, searches = TRADES }: { onAdd: (p: Prospect, trade: string) => string; bizId?: string; searches?: string[] }) {
  const auth = useAuth();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [trade, setTrade] = useState(searches[0] ?? '');
  const [place, setPlace] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<ProspectResult | null>(null);
  const [err, setErr] = useState('');
  const [added, setAdded] = useState<Record<number, string>>({});
  useEffect(() => {
    void prospectsEnabled().then(setEnabled).catch(() => setEnabled(false));
  }, []);

  if (enabled === null) return null;
  if (!enabled) {
    return (
      <section className="glass p-5" aria-label="Find shops">
        <h2 className="text-lg">Find businesses for me</h2>
        <p className="m-0 mt-1 text-sm text-muted">Off for now. It turns on once the site owner adds a Google Places key. Until then, add businesses by hand below.</p>
      </section>
    );
  }
  const go = async () => {
    if (!trade.trim() || !place.trim() || busy) return;
    setBusy(true);
    setErr('');
    setAdded({});
    const r = await searchProspects(await auth.token(), trade.trim(), place.trim(), bizId);
    setBusy(false);
    if ('error' in r) return setErr(ERR[r.error] ?? 'The search did not work. Try again later.');
    setOut(r);
  };
  return (
    <section className="glass p-5" aria-label="Find shops">
      <h2 className="text-lg">Find businesses for me</h2>
      <p className="m-0 mt-1 text-sm text-muted">Searches Google Maps. Each search counts toward your monthly allowance. Businesses another operator is already talking to are marked.</p>
      <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void go(); }}>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">Kind of business</span>
          <input className="field" list="trades" value={trade} maxLength={80} onChange={(e) => setTrade(e.target.value)} />
          <datalist id="trades">{searches.map((t) => <option key={t} value={t} />)}</datalist>
        </label>
        <label className="flex flex-col gap-1"><span className="text-sm font-semibold">Town or area</span><input className="field" value={place} maxLength={80} onChange={(e) => setPlace(e.target.value)} placeholder="Woodstock, GA" /></label>
        <button type="submit" className="btn btn-primary" disabled={busy || !trade.trim() || !place.trim()}><Search size={15} aria-hidden /> {busy ? 'Searching...' : 'Search'}</button>
      </form>
      {err && <p className="m-0 mt-3" role="alert">{err}</p>}
      {out && (
        <div className="mt-4" aria-live="polite">
          {out.prospects.length === 0 ? (
            <p className="m-0">Nothing found. Try a wider area or another word.</p>
          ) : (
            <>
              <p className="m-0 text-sm text-muted">{out.fitNote}</p>
              <ol className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
                {out.prospects.map((p, i) => (
                  <li key={i} className="tile flex flex-wrap items-start justify-between gap-3 p-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{p.name}</span>
                        <span className="rounded-full border border-line px-2 py-0.5 text-xs font-semibold" title="A rough guess from the listing, from 0 to 100">Fit {p.fit ?? 0}</span>
                        {p.taken && <span className="rounded-full border border-line px-2 py-0.5 text-xs font-semibold text-muted">Taken by another operator</span>}
                      </div>
                      <div className="text-muted">{[p.phone, p.rating !== undefined ? `${p.rating} stars` : '', p.reviews !== undefined ? `${p.reviews} reviews` : ''].filter(Boolean).join(' · ')}</div>
                      {p.address && <div className="text-faint">{p.address}</div>}
                      {p.why && p.why.length > 0 && (
                        <details className="mt-1"><summary className="cursor-pointer text-muted">Why this score</summary><ul className="m-0 mt-1 list-disc pl-5 text-muted">{p.why.map((w) => <li key={w}>{w}</li>)}</ul></details>
                      )}
                      {p.website && <a href={p.website} target="_blank" rel="noopener noreferrer nofollow" className="underline">Website</a>}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <button className="btn" disabled={!!added[i] || p.taken} onClick={() => setAdded((a) => ({ ...a, [i]: onAdd(p, trade.trim()) }))}><Plus size={15} aria-hidden /> Add to my prospects</button>
                      {added[i] && <span className="text-xs text-muted" role="status">{added[i]}</span>}
                    </div>
                  </li>
                ))}
              </ol>
            </>
          )}
          <p className="m-0 mt-3 text-sm text-muted">{out.terms}</p>
          <ul className="m-0 mt-2 list-disc pl-5 text-sm text-muted">{out.reminders.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
    </section>
  );
}
