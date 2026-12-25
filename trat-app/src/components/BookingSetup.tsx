import { useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import { copyText, Label } from './ui';
import { useAuth } from '../lib/authctx';
import { bookingLink, cancelBooking, DAY_NAMES, defaultPage, getMyBooking, parseTime, saveMyBooking, timeLabel, type BookingPage, type BookingRow } from '../lib/booking';

const ERR: Record<string, string> = {
  bad_slug: 'The link name can use only lowercase letters, numbers and dashes, 3 to 40 of them.',
  reserved_slug: 'That link name is taken by the site. Pick another.',
  slug_taken: 'Someone else already uses that link name. Pick another.',
  bad_name: 'Add the name shop owners will see.',
  bad_tz: 'Pick a time zone.',
  bad_days: 'Pick at least one day.',
  bad_hours: 'Open hours must be at least 15 minutes, on the quarter hour.',
  not_configured: 'Booking turns on once the database is set up for this site.',
  sign_in_required: 'Please sign in again.',
  network: "I couldn't reach the server. Try again.",
};
const ZONES = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu'];

/** The user's booking page: open times for 15-minute calls, and the calls already booked. onLink gets the page's address once it is open. */
export function BookingSetup({ onLink, link: used }: { onLink?: (url: string) => void; link?: string }) {
  const auth = useAuth();
  const signedIn = auth.enabled && !!auth.session;
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [p, setP] = useState<BookingPage>(defaultPage(ZONES.includes(here) ? here : 'America/New_York'));
  const [rows, setRows] = useState<BookingRow[]>([]);
  const [loaded, setLoaded] = useState<'no' | 'yes' | 'off'>('no');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!signedIn) return;
    void auth.token().then(getMyBooking).then((r) => {
      if (!r.ok) return setLoaded(r.j.error === 'not_configured' ? 'off' : 'yes');
      if (r.j.page) setP(r.j.page as BookingPage);
      setRows((r.j.bookings as BookingRow[]) ?? []);
      setLoaded('yes');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const next = { ...p, enabled: true };
    setP(next);
    const r = await saveMyBooking(await auth.token(), next);
    if (r.ok) {
      setMsg('Saved. Your booking page is open.');
      onLink?.(bookingLink(p.slug));
    } else setMsg(ERR[r.j.error] ?? 'It was not saved. Try again in a moment.');
    setBusy(false);
  };
  const cancel = async (id: string) => {
    const r = await cancelBooking(await auth.token(), id);
    if (r.ok) setRows((l) => l.filter((x) => x.id !== id));
    setMsg(r.ok ? 'Cancelled. Let them know; nothing was sent to them.' : 'It was not cancelled. Try again.');
  };
  const at = (iso: string) => new Intl.DateTimeFormat('en-US', { timeZone: p.tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  const link = p.slug ? bookingLink(p.slug) : '';
  const close = async () => {
    const next = { ...p, enabled: false };
    const r = await saveMyBooking(await auth.token(), next);
    if (r.ok) setP(next);
    setMsg(r.ok ? 'Closed. Nobody can book until you save it again.' : (ERR[r.j.error] ?? 'It was not saved. Try again in a moment.'));
  };

  if (!signedIn) return <p className="m-0 font-bold">{auth.enabled ? 'Sign in to set up your booking page.' : 'Booking needs sign-in, and sign-in is not set up on this site yet.'}</p>;
  if (loaded === 'off') return <p className="m-0 font-bold">{ERR.not_configured}</p>;
  return (
    <div className="tile p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h3>Your booking page</h3><span className={`tag ${p.enabled && used ? 'tag-pos' : ''}`}>{p.enabled ? 'Open' : 'Closed'}</span></div>
      <p className="m-0 mt-1 max-w-[60ch] text-muted">Shop owners pick a 15-minute call from your open times. The same page works for all your businesses.</p>
      <form className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2" onSubmit={save}>
        <Label text="Name shop owners see"><input className="field w-full" required value={p.name} maxLength={80} onChange={(e) => setP({ ...p, name: e.target.value })} /></Label>
        <Label text="Link name" hint={p.slug ? link.replace('https://', '') : 'Lowercase letters, numbers and dashes'}><input className="field w-full" required value={p.slug} maxLength={40} placeholder="your-name" onChange={(e) => setP({ ...p, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} /></Label>
        <Label text="Time zone"><select className="field w-full" value={p.tz} onChange={(e) => setP({ ...p, tz: e.target.value })}>{[...new Set([...ZONES, p.tz])].map((z) => <option key={z} value={z}>{z.split('/').pop()!.replace(/_/g, ' ')}</option>)}</select></Label>
        <div className="flex gap-3">
          <Label className="min-w-0 flex-1" text="From"><input className="field w-full" type="time" step={900} value={timeLabel(p.start)} onChange={(e) => { const v = parseTime(e.target.value); if (!Number.isNaN(v)) setP({ ...p, start: v }); }} /></Label>
          <Label className="min-w-0 flex-1" text="To"><input className="field w-full" type="time" step={900} value={timeLabel(p.end)} onChange={(e) => { const v = parseTime(e.target.value); if (!Number.isNaN(v)) setP({ ...p, end: v }); }} /></Label>
        </div>
        <fieldset className="m-0 border-0 p-0 sm:col-span-2">
          <legend className="mb-1.5 p-0 font-semibold">Days</legend>
          <span className="seg days">
            {DAY_NAMES.map((d, i) => (
              <label key={d}>
                <input type="checkbox" className="sr-only" checked={p.days.includes(i)} onChange={() => setP({ ...p, days: p.days.includes(i) ? p.days.filter((x) => x !== i) : [...p.days, i].sort() })} />{d}
              </label>
            ))}
          </span>
        </fieldset>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : p.enabled && used ? 'Save changes' : 'Open my booking page'}</button>
          {link && p.enabled && <button type="button" className="btn" onClick={() => void copyText(link, setMsg)}><Copy size={16} aria-hidden /> Copy link</button>}
          {p.enabled && <button type="button" className="btn btn-quiet" onClick={() => void close()}>Close it</button>}
          <span role="status">{msg}</span>
        </div>
      </form>
      {rows.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <h3>Calls booked</h3>
          <ul className="rule m-0 mt-1 list-none p-0">
            {rows.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="min-w-0"><strong>{at(b.start_at)}</strong><span className="block text-muted">{[b.name, b.business, b.email, b.phone].filter(Boolean).join(', ')}</span>{b.note && <span className="block">{b.note}</span>}</span>
                <button className="btn" onClick={() => void cancel(b.id)}>Cancel the call</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
