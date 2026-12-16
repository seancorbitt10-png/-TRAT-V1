import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Box, ChartNoAxesColumn, ChevronDown, Clapperboard, CreditCard, House, Layers, Menu, ScrollText, Settings, X, Zap } from 'lucide-react';
import { useApp } from '../lib/store';
import { TopoBackground } from './TopoBackground';
import { Logo } from './Logo';
import { PLAN_LABEL } from '../types';
import { useAuth } from '../lib/authctx';
import { InboxBell } from './Inbox';
import { BottomChat } from './BottomChat';
import { useOnline } from '../lib/online';

const NAV = [
  { to: '/', label: 'Dashboard', Icon: House, end: true },
  { to: '/agents', label: 'Agents', Icon: Box },
  { to: '/businesses', label: 'Businesses', Icon: Layers },
  { to: '/automation', label: 'Automation', Icon: Zap },
  { to: '/results', label: 'Results', Icon: ScrollText },
  { to: '/content', label: 'Content', Icon: Clapperboard },
  { to: '/analytics', label: 'Analytics', Icon: ChartNoAxesColumn },
  { to: '/finance', label: 'Finance', Icon: CreditCard },
  { to: '/settings', label: 'Settings', Icon: Settings },
];

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { state, reset } = useApp();
  const auth = useAuth();
  return (
    <nav className="glass flex h-full w-[248px] flex-col !rounded-[28px] p-3" aria-label="Main">
      <div className="flex items-center justify-between gap-2 pb-4 pl-4 pr-2 pt-5">
        <Logo size={30} />
        <InboxBell />
      </div>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {NAV.map(({ to, label, Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              onClick={onNavigate}
              className={({ isActive }) =>
                `group flex h-11 items-center gap-3 rounded-2xl px-4 font-normal no-underline transition-colors ${
                  isActive ? 'pill-on is-active font-medium text-fg' : 'text-fg/85 hover:bg-[var(--fill)] hover:text-fg'
                }`
              }
            >
              <Icon size={20} aria-hidden className="group-[.is-active]:text-gold" /> {label}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="mt-auto border-t border-line pt-3">
        <NavLink to="/settings" onClick={onNavigate} className="flex items-center gap-3 rounded-2xl p-2 no-underline hover:bg-[var(--fill)]">
          <span className="grid size-10 place-items-center rounded-full bg-[var(--pill-bg)] font-semibold text-gold shadow-[inset_0_1px_0_var(--tile-hi)]">{state.name.slice(0, 1).toUpperCase()}</span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate font-bold text-fg">{state.name}</span>
            <span className="block text-xs text-muted">{PLAN_LABEL[state.plan]} plan</span>
          </span>
          <ChevronDown size={16} className="text-muted" aria-hidden />
        </NavLink>
        {auth.enabled && auth.session && (
          <button className="btn mt-2 w-full" onClick={() => { void auth.signOut().then(reset); }} title={auth.session.user.email}>Sign out</button>
        )}
      </div>
    </nav>
  );
}

export default function Layout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { state } = useApp();
  const online = useOnline();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="flex h-full gap-4 p-4 lg:gap-5 lg:p-6">
      <TopoBackground />
      <div className="hidden lg:block"><Sidebar /></div>

      {open && (
        <div className="fixed inset-0 z-40 flex bg-black/50 p-4 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu" onClick={() => setOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="h-full"><Sidebar onNavigate={() => setOpen(false)} /></div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex items-center gap-3 lg:hidden">
          <button className="btn !size-11 !px-0" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}>{open ? <X size={20} /> : <Menu size={20} />}</button>
          <Logo size={24} />
          <span className="ml-auto"><InboxBell /></span>
        </div>
        {state.paused && (
          <div role="status" className="glass !rounded-2xl px-5 py-3 font-semibold" style={{ borderColor: 'var(--plan-pro)' }}>
            Everything is paused, so the AI is off and nothing runs. Resume in Settings.
          </div>
        )}
        {!online && (
          <div role="status" className="glass !rounded-2xl px-5 py-3 font-semibold">
            You're offline. Your work is saved on this device, and the agent will be back when your connection is.
          </div>
        )}
        <main className="scroll-thin min-h-0 flex-1 overflow-y-auto pr-1">
          <Outlet />
        </main>
        <BottomChat />
      </div>
    </div>
  );
}
