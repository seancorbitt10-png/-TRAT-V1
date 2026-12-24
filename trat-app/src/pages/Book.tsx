import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { PublicShell, Sheet } from '../components/PublicShell';
import { Label, Loading } from '../components/ui';
import { bookSlot, getSlots } from '../lib/booking';

const ERR: Record<string, string> = {
  not_configured: "Booking isn't open yet. Reply to the email instead and we'll find a time.",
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
  const [dayAt, setDayAt] = useState(0);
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
      const k = fmt(s, { weekday: 'short', month: 'short', day: 'numeric' });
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
  const today = byDay[Math.min(dayAt, byDay.length - 1)];

  return (
    <PublicShell seed={'book' + slug}>
      <Sheet>
        {done ? (
          <div role="status">
            <h1>You're booked</h1>
            <p className="num m-0 mt-5 text-[22px]">{fmt(done, { weekday: 'long', month: 'long', day: 'numeric' })}, {fmt(done, { hour: 'numeric', minute: '2-digit' })}</p>
            <p className="m-0 mt-1 text-muted">{zone}, 15 minutes with {info?.name}</p>
            <p className="m-0 mt-5">{info?.name} will call you or send a meeting link. If the time stops working for you, reply to the email you got from them.</p>
          </div>
        ) : !info ? (
          err ? <div role="status"><h1>No times to show</h1><p className="m-0 mt-3">{err}</p></div> : <Loading label="Loading open times" rows={4} />
        ) : (
          <form onSubmit={submit}>
            <h1>15 minutes with {info.name}</h1>
            <p className="m-0 mt-3 text-muted">A short call to see if the service fits your business. Times are in {zone}.</p>
            {byDay.length === 0 ? (
              <p className="m-0 mt-6 font-bold">No open times in the next two weeks. Reply to the email instead and we'll find a time.</p>
            ) : (
              <>
                <fieldset className="m-0 mt-7 min-w-0 border-0 p-0">
                  <legend className="mb-2 p-0 text-[17px] font-bold">Day</legend>
                  <div className="scroll-thin flex gap-2 overflow-x-auto pb-2">
                    {byDay.map(([d], i) => <button key={d} type="button" className="btn shrink-0" aria-pressed={dayAt === i} style={dayAt === i ? { background: 'var(--fg)', color: 'var(--bg)' } : undefined} onClick={() => { setDayAt(i); setPick(''); }}>{d}</button>)}
                  </div>
                </fieldset>
                <fieldset className="m-0 mt-5 border-0 p-0">
                  <legend className="mb-2 p-0 text-[17px] font-bold">Time</legend>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {today?.[1].map((s) => (
                      <label key={s} className="btn !px-1 tabular" style={pick === s ? { background: 'var(--fg)', color: 'var(--bg)' } : undefined}>
                        <input type="radio" name="slot" className="sr-only" value={s} checked={pick === s} onChange={() => setPick(s)} />{fmt(s, { hour: 'numeric', minute: '2-digit' })}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="mt-7 grid gap-4 border-t border-line pt-6 sm:grid-cols-2">
                  <Label text="Your name"><input className="field w-full" required value={f.name} onChange={set('name')} maxLength={80} autoComplete="name" /></Label>
                  <Label text="Email"><input className="field w-full" required type="email" value={f.email} onChange={set('email')} maxLength={200} autoComplete="email" /></Label>
                  <Label text={<>Business name <span className="font-normal text-muted">(optional)</span></>}><input className="field w-full" value={f.business} onChange={set('business')} maxLength={120} autoComplete="organization" /></Label>
                  <Label text={<>Phone for the call <span className="font-normal text-muted">(optional)</span></>}><input className="field w-full" value={f.phone} onChange={set('phone')} maxLength={30} inputMode="tel" autoComplete="tel" /></Label>
                  <Label className="sm:col-span-2" text={<>Anything to know first <span className="font-normal text-muted">(optional)</span></>}><textarea className="field w-full" rows={3} value={f.note} onChange={set('note')} maxLength={500} /></Label>
                  <label className="hidden" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></label>
                </div>
                {err && <p className="m-0 mt-4 font-bold text-neg" role="alert">{err}</p>}
                <button className="btn btn-primary btn-lg mt-6 w-full sm:w-auto" disabled={busy || !pick}>{busy ? 'Booking…' : pick ? `Book ${fmt(pick, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'Pick a time first'}</button>
                <p className="m-0 mt-4 text-sm text-muted">Your details go only to {info.name}, for this call.</p>
              </>
            )}
          </form>
        )}
      </Sheet>
    </PublicShell>
  );
}
