import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDesk } from '../lib/deskctx';
import { dayKey, dayOf, METRICS, usd } from '../lib/activity';
import { InboxBell } from './Inbox';
import { CalendarIcon } from './glyphs';
import { Month } from './Month';
import { Popover } from './Popover';

/** The bell and today's date, at the right of every page's heading. */
export function HeadTools() {
  return (
    <div className="flex flex-none items-center gap-[18px] max-lg:hidden">
      <InboxBell />
      <DatePill />
    </div>
  );
}

/** Today's date. Opens a calendar of booked calls and of what each past day brought. */
export function DatePill({ small = false }: { small?: boolean }) {
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const now = new Date();
  return (
    <>
      {small ? (
        <button ref={btn} className="pill grid size-[46px] flex-none place-items-center" aria-label="Calendar" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}><CalendarIcon size={22} /></button>
      ) : (
        <button ref={btn} className="pill flex h-[54px] flex-none items-center gap-[23px] pl-[19px] pr-[17px] text-[19.6px] font-[500] tracking-[-0.036em] [word-spacing:0.1em]" aria-label={`Calendar, today is ${now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
          <CalendarIcon size={26} /> {now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
        </button>
      )}
      {open && <Popover anchor={btn} label="Calendar" width={372} onClose={() => setOpen(false)}><Days close={() => setOpen(false)} /></Popover>}
    </>
  );
}

function Days({ close }: { close: () => void }) {
  const { stats, calls } = useDesk();
  const [pick, setPick] = useState(dayKey(new Date()));
  const on = (k: string) => calls.filter((c) => dayKey(new Date(c.start_at)) === k);
  const paid = new Set((stats ?? []).filter((r) => r.k === 'paid').map((r) => dayKey(new Date(r.t))));
  const did = METRICS.map((m) => ({ m, n: (stats ?? []).reduce((a, r) => a + (r.k === m.id && dayKey(new Date(r.t)) === pick ? Number(r.n) : 0), 0) })).filter((x) => x.n > 0);
  const booked = on(pick);
  return (
    <>
      <Month start={new Date()} onPress={setPick} mark={(k) => (k === pick ? 'on' : '')} dot={(k) => [on(k).length ? 'calls booked' : '', paid.has(k) ? 'clients paid' : ''].filter(Boolean).join(', ')} />
      <div className="mt-3 border-t border-line pt-3" aria-live="polite">
        <strong className="block">{dayOf(pick).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</strong>
        {booked.map((c) => (
          <p key={c.id} className="m-0 mt-2"><span className="font-semibold">{new Date(c.start_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>, 15-minute call with {c.name}{c.business ? ` from ${c.business}` : ''}{c.phone ? `, ${c.phone}` : ''}{c.note ? <span className="block text-[15px] text-muted">{c.note}</span> : null}</p>
        ))}
        {did.map(({ m, n }) => <p key={m.id} className="m-0 mt-2">{m.money ? usd(n / 100) : n.toLocaleString('en-US')} {n === 1 && !m.money ? m.one : m.noun}</p>)}
        {!booked.length && !did.length && <p className="m-0 mt-1 text-muted">Nothing on this day.</p>}
        <Link to="/settings#calls" onClick={close} className="link mt-3 inline-block text-[15px]">Your open times for calls</Link>
      </div>
    </>
  );
}
