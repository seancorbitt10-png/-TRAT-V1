import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ChevronDown, LogOut, Menu, X } from 'lucide-react';
import { useApp } from '../lib/store';
import { Logo } from './Logo';
import { useAuth } from '../lib/authctx';
import { InboxBell } from './Inbox';
import { DatePill } from './HeadTools';
import { BottomChat } from './BottomChat';
import { Popover } from './Popover';
import { ChartIcon, GearIcon, HomeIcon, LeadsIcon, PersonIcon, SearchIcon, ShieldIcon, StoreIcon, type IconProps } from './glyphs';
import { useOnline } from '../lib/online';
import { useBackground, useTopColor } from '../lib/backgroundctx';
import { useDesk } from '../lib/deskctx';

type Item = { to: string; label: string; Icon: (p: IconProps) => ReactNode; end?: boolean };
/** Only the pages that exist. Agents, Automation, Content and Finance from the picture join when they are built. */
const NAV: Item[] = [
  { to: '/', label: 'Dashboard', Icon: HomeIcon, end: true },
  { to: '/businesses', label: 'Businesses', Icon: StoreIcon },
  { to: '/prospects', label: 'Prospects', Icon: SearchIcon },
  { to: '/clients', label: 'Clients', Icon: PersonIcon },
  { to: '/leads', label: 'Leads', Icon: LeadsIcon },
  { to: '/analytics', label: 'Analytics', Icon: ChartIcon },
  { to: '/settings', label: 'Settings', Icon: GearIcon },
];

/** How many things on a page wait for the person: replies on Prospects, sign-ups on Clients. */
function useWaiting(): Record<string, number> {
  const { desk } = useDesk();
  return { '/prospects': desk?.replies.filter((r) => r.status === 'new').length ?? 0, '/clients': desk?.clients.filter((c) => c.status === 'ready').length ?? 0 };
}
const Count = ({ n }: { n: number }) => (n ? <span className="ml-auto grid h-[25px] min-w-[25px] place-items-center rounded-full border border-[#8a3ff2] bg-[var(--accent-solid)] px-1.5 text-[14px] font-bold leading-none tracking-normal tabular"><span className="sr-only">, </span>{n}<span className="sr-only"> waiting for you</span></span> : null);

function MainNav({ onNavigate }: { onNavigate?: () => void }) {
  const { desk } = useDesk();
  const waiting = useWaiting();
  const items = desk?.admin ? [...NAV, { to: '/admin', label: 'Admin', Icon: ShieldIcon }] : NAV;
  return (
    <nav className="scroll-none min-h-0 flex-1 overflow-y-auto" aria-label="Main">
      <ul className="m-0 flex list-none flex-col gap-[1.3px] p-0">
        {items.map(({ to, label, Icon, end }: Item) => (
          <li key={to} className="first:mb-[10px]">
            <NavLink to={to} end={end} onClick={onNavigate} className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}>
              <Icon size={26.5} /> {label}<Count n={waiting[to] ?? 0} />
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The person at the foot of the menu. Opens a small menu with their email, Settings and Sign out. */
function Account({ onNavigate }: { onNavigate?: () => void }) {
  const { state } = useApp();
  const { leave } = useBackground();
  const auth = useAuth();
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const go = () => { setOpen(false); onNavigate?.(); };
  return (
    <div className="mx-1 mt-3 border-t border-[#4c4c4e] pt-[27px] short:pt-4">
      <button ref={btn} className="flex w-full cursor-pointer items-center rounded-2xl border-0 bg-transparent p-0 pl-[7px] text-left text-fg" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="grid mr-5 size-12 flex-none place-items-center rounded-full bg-[radial-gradient(circle_at_50%_40%,#2b2b2b,#1f1f1f)]">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden><circle cx="12" cy="6.300" r="5" /><path d="M1.500 22.500c.6-5 5-8.300 10.500-8.300s9.900 3.300 10.500 8.300" /></svg>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[18.6px] font-[530] leading-[25px] tracking-[-0.045em]">{state.name || 'Your account'}</span>
          <span className="block text-[16.8px] leading-[25px] tracking-[-0.035em] text-[#dcdcde]">Founder</span>
        </span>
        <ChevronDown size={25} strokeWidth={2.5} aria-hidden className="ml-1 -mr-px flex-none" />
      </button>
      {open && (
        <Popover anchor={btn} label="Your account" width={272} up onClose={() => setOpen(false)}>
          {auth.session && <p className="m-0 mb-3 truncate border-b border-line pb-3 text-muted" title={auth.session.user.email}>{auth.session.user.email}</p>}
          <Link to="/settings" onClick={go} className="btn btn-quiet w-full !justify-start"><GearIcon size={20} /> Settings</Link>
          {auth.enabled && auth.session && <button className="btn btn-quiet w-full !justify-start" onClick={() => void leave()}><LogOut size={20} aria-hidden /> Sign out</button>}
        </Popover>
      )}
    </div>
  );
}

export default function Layout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { state } = useApp();
  const online = useOnline();
  const { look } = useBackground();
  useTopColor();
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
    <div {...look} className="map shell flex h-dvh flex-col lg:flex-row">
      <a href="#main" className="btn btn-primary absolute left-3 top-3 z-50 -translate-y-24 focus:translate-y-0" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>Skip to the page</a>
      <aside className="panel side hidden w-[261px] shrink-0 flex-col px-[17px] pb-[25px] pt-4 lg:flex">
        <div className="mb-[13px] pl-[21px]"><Link to="/" aria-label="$TRAT, dashboard" className="inline-flex rounded-xl no-underline"><Logo size={64} /></Link></div>
        <MainNav />
        <Account />
      </aside>

      <div className="topbar flex shrink-0 items-center justify-between px-4 pb-1 pt-3 lg:hidden">
        <Link to="/" aria-label="$TRAT, dashboard" className="inline-flex rounded-xl no-underline"><Logo size={46} /></Link>
        <span className="flex items-center gap-2">
          <InboxBell small />
          <DatePill small />
          <button className="pill grid size-[46px] place-items-center" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={23} /></button>
        </span>
      </div>
      {open && (
        <div {...look} className="map fixed inset-0 z-40 p-3 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="panel side flex h-full flex-col px-[17px] pb-6 pt-4">
            <div className="mb-5 flex items-center justify-between pl-4"><Logo size={52} /><button ref={close} className="pill grid size-[46px] place-items-center" aria-label="Close menu" onClick={() => setOpen(false)}><X size={23} /></button></div>
            <MainNav onNavigate={() => setOpen(false)} />
            <Account onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 lg:gap-[21px]">
        {state.paused && (
          <div role="status" className="shrink-0 rounded-[18px] border border-[#8a3ff2] bg-[var(--accent-solid)] px-6 py-3 font-semibold max-lg:mx-3">
            Everything is paused, so the AI is off and nothing runs. Resume in Settings.
          </div>
        )}
        {!online && (
          <div role="status" className="shrink-0 rounded-[18px] border border-[var(--edge)] bg-[#141416] px-6 py-3 font-semibold max-lg:mx-3">
            You're offline. Your work is saved on this device, and the agent will be back when your connection is.
          </div>
        )}
        <main ref={main} id="main" tabIndex={-1} className="scroll-none min-h-0 flex-1 overflow-y-auto rounded-[23px] outline-none">
          <div className="flex min-h-full w-full flex-col gap-3 max-lg:px-3 max-lg:pt-2 lg:gap-[25px]"><Outlet /></div>
        </main>
        <BottomChat />
        <nav className="grid shrink-0 grid-cols-5 border-t border-[var(--edge-soft)] bg-[#050506] pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Pages">
          {NAV.slice(0, 5).map(({ to, label, Icon, end }) => (
            <NavLink key={to} to={to} end={end} className="group flex min-h-[62px] flex-col items-center justify-center gap-1 text-[12.5px] font-semibold tracking-[-0.02em] max-[374px]:text-[11px] text-fg no-underline">
              <span className="relative grid h-[30px] w-[54px] place-items-center rounded-full border border-transparent group-aria-[current=page]:border-[#8a3ff2] group-aria-[current=page]:bg-[var(--accent-solid)]">
                <Icon size={21} />
                {!!waiting[to] && <span className="absolute right-1.5 top-0 size-2.5 rounded-full border border-black bg-[var(--chart)]"><span className="sr-only">, {waiting[to]} waiting for you</span></span>}
              </span>
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
