import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from './authctx';
import { deskError, getConnect, getDesk, getStats, type ConnectView, type DeskState, type StatRow } from './deskApi';
import { getLeads, type Lead } from './leads';
import { getMyBooking, type BookingRow } from './booking';

interface Ctx {
  /** Everything the server holds about this person's businesses. Null until it has loaded. */
  desk: DeskState | null;
  /** Counts for the home chart. Null while loading or when they could not be read. */
  stats: StatRow[] | null;
  /** What the to-do list and the calendar also need: the Stripe account, enquiries and booked calls. */
  connect: ConnectView | null;
  leads: Lead[];
  calls: BookingRow[];
  state: 'signed_out' | 'loading' | 'ready' | 'error';
  error: string;
  reload: () => Promise<void>;
}
const NO_SIDE = { connect: null, leads: [], calls: [] };
const DeskCtx = createContext<Ctx | null>(null);

/** Loads the server's side once for the whole app, so every page shows the same numbers and none of them loads twice. */
export function DeskProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const [desk, setDesk] = useState<DeskState | null>(null);
  const [stats, setStats] = useState<StatRow[] | null>(null);
  const [state, setState] = useState<Ctx['state']>('loading');
  const [error, setError] = useState('');
  const [side, setSide] = useState<Pick<Ctx, 'connect' | 'leads' | 'calls'>>(NO_SIDE);
  const uid = auth.enabled ? auth.session?.user.id : undefined;
  const last = useRef(0);
  const token = useRef(auth.token);
  token.current = auth.token;

  const reload = useCallback(async () => {
    if (!uid) return;
    last.current = Date.now();
    const t = await token.current();
    const [d, s] = await Promise.all([getDesk(t), getStats(t)]);
    if ('error' in d) {
      setError(deskError(d.error));
      setState((x) => (x === 'ready' ? x : 'error'));
    } else {
      setDesk(d);
      setError('');
      setState('ready');
    }
    setStats(s);
    if ('error' in d || !d.copies.length) return;
    const [connect, l, b] = await Promise.all([getConnect(t), getLeads(t), getMyBooking(t)]);
    setSide({ connect, leads: 'leads' in l ? l.leads : [], calls: b.ok && Array.isArray(b.j.bookings) ? (b.j.bookings as BookingRow[]) : [] });
  }, [uid]);

  useEffect(() => {
    setDesk(null);
    setStats(null);
    setSide(NO_SIDE);
    setState(uid ? 'loading' : 'signed_out');
    if (uid) void reload();
  }, [uid, reload]);
  // Coming back to the tab after a while shows what happened meanwhile.
  useEffect(() => {
    const onShow = () => { if (!document.hidden && Date.now() - last.current > 60_000) void reload(); };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [reload]);

  const value = useMemo(() => ({ desk, stats, ...side, state, error, reload }), [desk, stats, side, state, error, reload]);
  return <DeskCtx.Provider value={value}>{children}</DeskCtx.Provider>;
}
export function useDesk() {
  const c = useContext(DeskCtx);
  if (!c) throw new Error('useDesk must be used inside DeskProvider');
  return c;
}
