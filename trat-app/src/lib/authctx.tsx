import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AUTH_ENABLED, finishEmailLink, freshSession, loadSession, signOut as doSignOut, takeEmailLink, type Session } from './auth';

// Read a Supabase email link before the router starts, so the router never tries to open it as a page.
const emailLink = takeEmailLink();

interface Ctx {
  enabled: boolean;
  session: Session | null;
  setSession: (s: Session | null) => void;
  /** Valid access token for server calls, or '' when not signed in. */
  token: () => Promise<string>;
  signOut: () => Promise<void>;
  /** A message for the sign-in screen after someone opened an email link, or ''. */
  linkNote: string;
  /** True after someone opened a password reset link, until they set a new password. */
  recovery: boolean;
  endRecovery: () => void;
}
const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => (AUTH_ENABLED ? loadSession() : null));
  const isReset = emailLink?.kind === 'tokens' && emailLink.type === 'recovery';
  const [linkNote, setLinkNote] = useState(emailLink?.kind === 'tokens' ? (isReset ? 'Opening your reset link…' : 'Confirming your email…') : '');
  const [recovery, setRecovery] = useState(false);
  const endRecovery = useCallback(() => setRecovery(false), []);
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
    if (!emailLink) return;
    void finishEmailLink(emailLink).then((r) => {
      if (r?.session) {
        setSession(r.session);
        setLinkNote('');
        if (isReset) setRecovery(true);
      } else setLinkNote(r?.error ?? '');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!AUTH_ENABLED || !session) return;
    void freshSession(session).then((s) => {
      if (!s) setSession(null);
    });
    // only on first load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const value = useMemo(() => ({ enabled: AUTH_ENABLED, session, setSession, token, signOut, linkNote, recovery, endRecovery }), [session, token, signOut, linkNote, recovery, endRecovery]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
