import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { House, Inbox, Layers, LogOut, Menu, Search, Settings, ShieldCheck, Users, X, type LucideIcon } from 'lucide-react';
import { useApp } from '../lib/store';
import { Logo } from './Logo';
import { Rosette } from './Rosette';
import { useAuth } from '../lib/authctx';
import { InboxBell } from './Inbox';
import { BottomChat } from './BottomChat';
import { useOnline } from '../lib/online';
import { useDesk } from '../lib/deskctx';

type Item = { to: string; label: string; Icon: LucideIcon; end?: boolean };
const NAV: Item[] = [
  { to: '/', label: 'Home', Icon: House, end: true },
  { to: '/businesses', label: 'Businesses', Icon: Layers },
  { to: '/prospects', label: 'Prospects', Icon: Search },
  { to: '/clients', label: 'Clients', Icon: Users },
  { to: '/leads', label: 'Leads', Icon: Inbox },
  { to: '/settings', label: 'Settings', Icon: Settings },
];

/** How many things on a page wait for the person: replies on Prospects, sign-ups on Clients. */
function useWaiting(): Record<string, number> {
  const { desk } = useDesk();
  return { '/prospects': desk?.replies.filter((r) => r.status === 'new').length ?? 0, '/clients': desk?.clients.filter((c) => c.status === 'ready').length ?? 0 };
}
const Count = ({ n }: { n: number }) => (n ? <span className="tag tag-you ml-auto !min-h-[22px] tabular"><span className="sr-only">, </span>{n}<span className="sr-only"> waiting for you</span></span> : null);

function MainNav({ onNavigate }: { onNavigate?: () => void }) {
  const { state, reset } = useApp();
  const auth = useAuth();
  const { desk } = useDesk();
  const waiting = useWaiting();
  const items = desk?.admin ? [...NAV, { to: '/admin', label: 'Admin', Icon: ShieldCheck }] : NAV;
  return (
    <nav className="flex min-h-0 flex-1 flex-col" aria-label="Main">
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {items.map(({ to, label, Icon, end }: Item) => (
          <li key={to}>
            <NavLink to={to} end={end} onClick={onNavigate} className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}>
              <Icon size={19} aria-hidden /> {label}<Count n={waiting[to] ?? 0} />
            </NavLink>
          </li>
        ))}
      </ul>
      {auth.enabled && auth.session && (
        <div className="mt-auto border-t border-line pt-4">
          <p className="m-0 truncate px-3 font-bold">{state.name || 'Your account'}</p>
          <p className="m-0 truncate px-3 text-sm text-muted" title={auth.session.user.email}>{auth.session.user.email}</p>
          <button className="nav-link mt-1 w-full cursor-pointer border-0 bg-transparent !px-3" onClick={() => { void auth.signOut().then(reset); }}><LogOut size={18} aria-hidden /> Sign out</button>
        </div>
      )}
    </nav>
  );
}

export default function Layout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { state } = useApp();
  const online = useOnline();
  const waiting = useWaiting();
  const main = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => { setOpen(false); main.current?.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="paper flex h-dvh flex-col lg:flex-row">
      <a href="#main" className="btn btn-primary absolute left-3 top-3 z-50 -translate-y-24 focus:translate-y-0" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>Skip to the page</a>
      <aside className="pine relative hidden w-[238px] shrink-0 flex-col overflow-hidden border-r border-line px-4 pb-5 pt-6 lg:flex">
        <Rosette seed="strat" className="absolute -bottom-32 -left-36 w-[420px] max-w-none" />
        <div className="relative mb-7 flex items-center justify-between pl-2"><Logo size={28} /><InboxBell /></div>
        <div className="relative flex min-h-0 flex-1 flex-col"><MainNav /></div>
      </aside>

      <div className="pine flex shrink-0 items-center justify-between border-b border-line px-4 py-2 lg:hidden">
        <Logo size={25} />
        <span className="flex items-center gap-1">
          <InboxBell />
          <button className="btn btn-icon btn-quiet" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={22} /></button>
        </span>
      </div>
      {open && (
        <div className="pine fixed inset-0 z-40 flex flex-col px-4 pb-6 pt-2 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="mb-5 flex items-center justify-between"><Logo size={25} /><button ref={close} className="btn btn-icon btn-quiet" aria-label="Close menu" onClick={() => setOpen(false)}><X size={22} /></button></div>
          <MainNav onNavigate={() => setOpen(false)} />
        </div>
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {state.paused && (
          <div role="status" className="shrink-0 bg-[var(--accent-solid)] px-5 py-2.5 font-bold text-[var(--accent-fg)] lg:px-10">
            Everything is paused, so the AI is off and nothing runs. Resume in Settings.
          </div>
        )}
        {!online && (
          <div role="status" className="shrink-0 border-b border-line bg-surface-2 px-5 py-2.5 font-bold lg:px-10">
            You're offline. Your work is saved on this device, and the agent will be back when your connection is.
          </div>
        )}
        <main ref={main} id="main" tabIndex={-1} className="scroll-thin min-h-0 flex-1 overflow-y-auto outline-none">
          <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-5 px-4 py-6 sm:px-7 lg:px-10 lg:py-9"><Outlet /></div>
        </main>
        <BottomChat />
        <nav className="pine grid shrink-0 grid-cols-5 border-t border-line pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Pages">
          {NAV.slice(0, 5).map(({ to, label, Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[12px] font-bold no-underline ${isActive ? 'text-fg shadow-[inset_0_3px_0_var(--accent-solid)]' : 'text-muted'}`}>
              <Icon size={20} aria-hidden />{label}
              {!!waiting[to] && <span className="absolute left-1/2 top-1.5 ml-2 size-2.5 rounded-full bg-[var(--accent-solid)]"><span className="sr-only">, {waiting[to]} waiting for you</span></span>}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
