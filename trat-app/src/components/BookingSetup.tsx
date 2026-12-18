import { useEffect, useState } from 'react';
import { CalendarClock, Copy } from 'lucide-react';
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

/** The operator's booking page: open times for 15-minute calls, and the calls already booked. */
export function BookingSetup({ onLink }: { onLink: (url: string) => void }) {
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
    const r = await saveMyBooking(await auth.token(), p);
    if (r.ok) {
      setMsg(p.enabled ? 'Saved. Your booking page is open.' : 'Saved. Your booking page is closed until you tick Open.');
      if (p.enabled) onLink(bookingLink(p.slug));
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

  return (
    <details className="glass p-5">
      <summary className="cursor-pointer text-lg font-semibold">
        <CalendarClock size={18} aria-hidden className="mr-2 inline" />Your booking page
        <span className="ml-2 text-sm font-normal text-muted">{rows.length ? `${rows.length} call${rows.length === 1 ? '' : 's'} booked.` : p.enabled ? 'Open.' : 'Closed.'}</span>
      </summary>
      <p className="m-0 mt-2 max-w-prose text-sm text-muted">Shop owners pick a 15-minute call from your open times. Saving with Open ticked puts the link in your emails. Booked calls show here; nobody is emailed automatically.</p>
      {!signedIn ? (
        <p className="m-0 mt-3 text-sm font-semibold">{auth.enabled ? 'Sign in to set up your booking page.' : 'Booking needs sign-in, and sign-in is not set up on this site yet.'}</p>
      ) : loaded === 'off' ? (
        <p className="m-0 mt-3 text-sm font-semibold">{ERR.not_configured}</p>
      ) : (
        <>
          <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={save}>
            <label className="text-sm"><span className="mb-1 block font-semibold">Name shop owners see</span><input className="field w-full" value={p.name} maxLength={80} onChange={(e) => setP({ ...p, name: e.target.value })} /></label>
            <label className="text-sm"><span className="mb-1 block font-semibold">Link name</span><input className="field w-full" value={p.slug} maxLength={40} placeholder="sean" onChange={(e) => setP({ ...p, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} /></label>
            <label className="text-sm"><span className="mb-1 block font-semibold">Time zone</span>
              <select className="field w-full" value={p.tz} onChange={(e) => setP({ ...p, tz: e.target.value })}>{[...new Set([...ZONES, p.tz])].map((z) => <option key={z} value={z}>{z.replace('_', ' ')}</option>)}</select>
            </label>
            <div className="flex gap-3">
              <label className="flex-1 text-sm"><span className="mb-1 block font-semibold">From</span><input className="field w-full" type="time" step={900} value={timeLabel(p.start)} onChange={(e) => { const v = parseTime(e.target.value); if (!Number.isNaN(v)) setP({ ...p, start: v }); }} /></label>
              <label className="flex-1 text-sm"><span className="mb-1 block font-semibold">To</span><input className="field w-full" type="time" step={900} value={timeLabel(p.end)} onChange={(e) => { const v = parseTime(e.target.value); if (!Number.isNaN(v)) setP({ ...p, end: v }); }} /></label>
            </div>
            <fieldset className="m-0 flex flex-wrap gap-2 border-0 p-0 sm:col-span-2">
              <legend className="mb-1 text-sm font-semibold">Days</legend>
              {DAY_NAMES.map((d, i) => (
                <label key={d} className={`btn cursor-pointer ${p.days.includes(i) ? 'pill-on' : ''}`}>
                  <input type="checkbox" className="sr-only" checked={p.days.includes(i)} onChange={() => setP({ ...p, days: p.days.includes(i) ? p.days.filter((x) => x !== i) : [...p.days, i].sort() })} />{d}
                </label>
              ))}
            </fieldset>
            <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={p.enabled} onChange={(e) => setP({ ...p, enabled: e.target.checked })} /> Open: shop owners can book</label>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <button className="btn btn-primary" disabled={busy}>Save</button>
              {link && p.enabled && <button type="button" className="btn" onClick={() => void navigator.clipboard?.writeText(link).then(() => setMsg('Link copied.'), () => setMsg(link))}><Copy size={16} aria-hidden /> Copy link</button>}
              <span className="text-sm text-muted" role="status">{msg}</span>
            </div>
          </form>
          {rows.length > 0 && (
            <ul className="m-0 mt-4 flex list-none flex-col gap-2 p-0">
              {rows.map((b) => (
                <li key={b.id} className="tile flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <span><strong>{at(b.start_at)}</strong> · {[b.name, b.business, b.email, b.phone].filter(Boolean).join(' · ')}{b.note && <span className="block text-muted">{b.note}</span>}</span>
                  <button className="btn" onClick={() => void cancel(b.id)}>Cancel</button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </details>
  );
}
