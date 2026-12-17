import { useEffect, useState } from 'react';
import { Copy, Search } from 'lucide-react';
import { useAuth } from '../lib/authctx';
import { prospectsEnabled, searchProspects, type ProspectResult } from '../lib/agent';
import type { Playbook } from '../lib/playbook';

const ERR: Record<string, string> = {
  daily_limit: "You've used today's allowance. Try again tomorrow.",
  sign_in_required: 'Please sign in again to search.',
  user_paused: 'Your kill switch is on. Turn it off in Settings to search.',
  paused: 'Searching is paused right now.',
  source_error: "The listings service didn't answer. Try again in a minute.",
  network: "I couldn't reach the server. Check your connection and try again.",
};

/**
 * "Find prospects for me". Only shown as available when a real listings source is configured on the server.
 * Results are shown, not saved, and come only from the source. Nothing is invented.
 */
export function ProspectFinder({ playbook, niche }: { playbook?: Playbook; niche?: string }) {
  const auth = useAuth();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [category, setCategory] = useState(niche ?? '');
  const [place, setPlace] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<ProspectResult | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    void prospectsEnabled().then(setEnabled);
  }, []);
  const lockedReason = playbook?.tasks.flatMap((t) => t.actions).find((a) => a.id === 'auto' && a.kind === 'locked')?.reason;
  if (enabled === null) return null;
  if (!enabled) {
    return lockedReason ? (
      <section className="glass p-5" aria-label="Find prospects">
        <h2 className="text-lg">Find prospects for me</h2>
        <p className="m-0 mt-1 text-sm text-muted">Not available yet. {lockedReason}</p>
      </section>
    ) : null;
  }
  const go = async () => {
    if (!category.trim() || !place.trim() || busy) return;
    setBusy(true);
    setErr('');
    const r = await searchProspects(await auth.token(), category.trim(), place.trim());
    setBusy(false);
    if ('error' in r) return setErr(ERR[r.error] ?? 'The search did not work. Try again later.');
    setOut(r);
  };
  const asText = (r: ProspectResult) => r.prospects.map((p) => [p.name, p.website, p.phone, p.address].filter(Boolean).join(' | ')).join('\n');
  return (
    <section className="glass p-5" aria-label="Find prospects">
      <h2 className="text-lg">Find prospects for me</h2>
      <p className="m-0 mt-1 text-sm text-muted">Searches public business listings. Each search counts as one agent message for today.</p>
      <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void go(); }}>
        <label className="flex flex-col gap-1"><span className="text-sm font-semibold">Kind of business</span><input className="field" value={category} maxLength={80} onChange={(e) => setCategory(e.target.value)} placeholder="dentists" /></label>
        <label className="flex flex-col gap-1"><span className="text-sm font-semibold">Town or area</span><input className="field" value={place} maxLength={80} onChange={(e) => setPlace(e.target.value)} placeholder="Woodstock, GA" /></label>
        <button type="submit" className="btn btn-primary" disabled={busy || !category.trim() || !place.trim()}><Search size={15} aria-hidden /> {busy ? 'Searching...' : 'Search'}</button>
      </form>
      {err && <p className="m-0 mt-3" role="alert">{err}</p>}
      {out && (
        <div className="mt-4" aria-live="polite">
          <p className="m-0 text-sm text-muted">{out.terms}</p>
          {out.prospects.length === 0 ? (
            <p className="m-0 mt-2">No listings found. Try a wider area or another word for the kind of business.</p>
          ) : (
            <>
              <ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0">
                {out.prospects.map((p, i) => (
                  <li key={i} className="tile p-3 text-sm"><span className="font-bold">{p.name}</span>{p.website && <> · <a href={p.website} target="_blank" rel="noopener noreferrer nofollow">website</a></>}{p.phone && <> · {p.phone}</>}{p.address && <span className="block text-muted">{p.address}</span>}</li>
                ))}
              </ul>
              <button className="btn mt-2" onClick={() => void navigator.clipboard?.writeText(asText(out))}><Copy size={14} aria-hidden /> Copy list</button>
            </>
          )}
          <ul className="m-0 mt-3 list-disc pl-5 text-sm text-muted">{out.reminders.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
    </section>
  );
}
