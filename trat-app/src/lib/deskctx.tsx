import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from './authctx';
import { deskError, getDesk, getStats, type DeskState, type StatRow } from './deskApi';

interface Ctx {
  /** Everything the server holds about this person's businesses. Null until it has loaded. */
  desk: DeskState | null;
  /** Counts for the home chart. Null while loading or when they could not be read. */
  stats: StatRow[] | null;
  state: 'signed_out' | 'loading' | 'ready' | 'error';
  error: string;
  reload: () => Promise<void>;
}
const DeskCtx = createContext<Ctx | null>(null);

/** Loads the server's side once for the whole app, so every page shows the same numbers and none of them loads twice. */
export function DeskProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const [desk, setDesk] = useState<DeskState | null>(null);
  const [stats, setStats] = useState<StatRow[] | null>(null);
  const [state, setState] = useState<Ctx['state']>('loading');
  const [error, setError] = useState('');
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
  }, [uid]);

  useEffect(() => {
    setDesk(null);
    setStats(null);
    setState(uid ? 'loading' : 'signed_out');
    if (uid) void reload();
  }, [uid, reload]);
  // Coming back to the tab after a while shows what happened meanwhile.
  useEffect(() => {
    const onShow = () => { if (!document.hidden && Date.now() - last.current > 60_000) void reload(); };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [reload]);

  const value = useMemo(() => ({ desk, stats, state, error, reload }), [desk, stats, state, error, reload]);
  return <DeskCtx.Provider value={value}>{children}</DeskCtx.Provider>;
}
export function useDesk() {
  const c = useContext(DeskCtx);
  if (!c) throw new Error('useDesk must be used inside DeskProvider');
  return c;
}
