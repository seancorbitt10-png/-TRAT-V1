import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CalendarCheck } from 'lucide-react';
import { Logo } from '../components/Logo';
import { TopoBackground } from '../components/TopoBackground';
import { bookSlot, getSlots } from '../lib/booking';

const ERR: Record<string, string> = {
  not_configured: "Booking isn't open on this site yet. Reply to the email instead and we'll find a time.",
  not_found: "This booking page isn't open. Reply to the email instead and we'll find a time.",
  slot_taken: 'Someone just took that time. Pick another one.',
  rate_limited: 'Too many tries from here. Please try again later.',
  bad_request: 'Please add your name and a working email.',
  network: "We couldn't reach the server. Check your connection and try again.",
};

/** Public page where a shop owner picks a 15-minute call. No sign-in. */
export default function Book() {
  const { slug = '' } = useParams();
  const [info, setInfo] = useState<{ name: string; tz: string; slots: string[] } | null>(null);
  const [err, setErr] = useState('');
  const [pick, setPick] = useState('');
  const [f, setF] = useState({ name: '', email: '', business: '', phone: '', note: '', website: '' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const load = () => void getSlots(slug).then((r) => (r.ok ? setInfo({ name: String(r.j.name), tz: String(r.j.tz), slots: (r.j.slots as string[]) ?? [] }) : setErr(ERR[r.j.error] ?? ERR.not_found)));
  useEffect(load, [slug]);
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: info?.tz, ...o }).format(new Date(iso));
  const byDay = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const s of info?.slots ?? []) {
      const k = fmt(s, { weekday: 'long', month: 'short', day: 'numeric' });
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return [...m.entries()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info]);
  const zone = info ? new Intl.DateTimeFormat('en-US', { timeZone: info.tz, timeZoneName: 'long' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value : '';
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !pick) return;
    setBusy(true);
    setErr('');
    const r = await bookSlot({ slug, start: pick, ...f });
    if (r.ok) setDone(pick);
    else {
      setErr(ERR[r.j.error] ?? 'Something went wrong. Try again in a moment.');
      if (r.j.error === 'slot_taken') { setPick(''); load(); }
    }
    setBusy(false);
  };

  return (
    <div className="relative min-h-dvh">
      <TopoBackground />
      <main className="relative mx-auto flex max-w-2xl flex-col gap-4 px-4 py-10">
        <Logo size={34} />
        <section className="glass p-6 sm:p-8">
          {done ? (
            <div role="status">
              <h1 className="flex items-center gap-2 text-2xl"><CalendarCheck aria-hidden /> You're booked</h1>
              <p className="mt-2">15 minutes with {info?.name} on {fmt(done, { weekday: 'long', month: 'long', day: 'numeric' })} at {fmt(done, { hour: 'numeric', minute: '2-digit' })} ({zone}).</p>
              <p className="mt-2 text-muted">{info?.name} will call you or send a meeting link. If the time stops working, reply to the email you got.</p>
            </div>
          ) : !info ? (
            <p role="status">{err || 'Loading open times…'}</p>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-4">
              <div>
                <h1 className="text-2xl">Book 15 minutes with {info.name}</h1>
                <p className="m-0 mt-1 text-muted">A short call about missed-call text-back for your shop. Times are in {zone}.</p>
              </div>
              {byDay.length === 0 ? (
                <p className="m-0">No open times in the next two weeks. Reply to the email instead and we'll find a time.</p>
              ) : (
                <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
                  <legend className="mb-2 font-semibold">Pick a time</legend>
                  {byDay.map(([d, list]) => (
                    <div key={d}>
                      <p className="m-0 mb-1 text-sm font-semibold">{d}</p>
                      <div className="flex flex-wrap gap-2">
                        {list.map((s) => (
                          <label key={s} className={`btn cursor-pointer ${pick === s ? 'pill-on' : ''}`}>
                            <input type="radio" name="slot" className="sr-only" value={s} checked={pick === s} onChange={() => setPick(s)} />
                            {fmt(s, { hour: 'numeric', minute: '2-digit' })}
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </fieldset>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm"><span className="mb-1 block font-semibold">Your name</span><input className="field w-full" required value={f.name} onChange={set('name')} maxLength={80} autoComplete="name" /></label>
                <label className="text-sm"><span className="mb-1 block font-semibold">Email</span><input className="field w-full" required type="email" value={f.email} onChange={set('email')} maxLength={200} autoComplete="email" /></label>
                <label className="text-sm"><span className="mb-1 block font-semibold">Shop name (optional)</span><input className="field w-full" value={f.business} onChange={set('business')} maxLength={120} autoComplete="organization" /></label>
                <label className="text-sm"><span className="mb-1 block font-semibold">Phone for the call (optional)</span><input className="field w-full" value={f.phone} onChange={set('phone')} maxLength={30} inputMode="tel" autoComplete="tel" /></label>
                <label className="text-sm sm:col-span-2"><span className="mb-1 block font-semibold">Anything to know first (optional)</span><textarea className="field min-h-20 w-full" value={f.note} onChange={set('note')} maxLength={500} /></label>
                <label className="hidden" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></label>
              </div>
              <p className="m-0 text-sm text-muted">Your details go only to {info.name}, for this call.</p>
              {err && <p className="m-0 text-sm" role="alert">{err}</p>}
              <button className="btn btn-primary self-start" disabled={busy || !pick}>Book this time</button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
