import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AUTH_ENABLED, freshSession, loadSession, signOut as doSignOut, type Session } from './auth';

interface Ctx {
  enabled: boolean;
  session: Session | null;
  setSession: (s: Session | null) => void;
  /** Valid access token for server calls, or '' when not signed in. */
  token: () => Promise<string>;
  signOut: () => Promise<void>;
}
const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => (AUTH_ENABLED ? loadSession() : null));
  const token = useCallback(async () => {
    if (!session) return '';
    const s = await freshSession(session);
    if (!s) {
      setSession(null);
      return '';
    }
    if (s !== session) setSession(s);
    return s.access_token;
  }, [session]);
  const signOut = useCallback(async () => {
    const s = session;
    setSession(null);
    await doSignOut(s);
  }, [session]);
  useEffect(() => {
    if (!AUTH_ENABLED || !session) return;
    void freshSession(session).then((s) => {
      if (!s) setSession(null);
    });
    // only on first load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const value = useMemo(() => ({ enabled: AUTH_ENABLED, session, setSession, token, signOut }), [session, token, signOut]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
