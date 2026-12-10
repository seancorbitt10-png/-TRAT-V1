// Sign-in and saved data through Supabase, using its plain web addresses so no extra library is needed.
// The anon key is public by design; what protects data is the row-level security in supabase/schema.sql.
const URL_ = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '').replace(/\/+$/, '');
const ANON = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';
export const AUTH_ENABLED = !!(URL_ && ANON);

export interface Session {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user: { id: string; email: string };
}
const KEY = 'trat.auth.v1';

const head = (token?: string) => ({ 'content-type': 'application/json', apikey: ANON, authorization: 'Bearer ' + (token || ANON) });

export function loadSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    return s && s.access_token && s.refresh_token && s.user?.id ? (s as Session) : null;
  } catch {
    return null;
  }
}
function saveSession(s: Session | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage can be unavailable */
  }
}
function toSession(j: any): Session | null {
  if (!j?.access_token || !j?.refresh_token || !j?.user?.id) return null;
  return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at ?? Math.floor(Date.now() / 1000) + (j.expires_in ?? 3600), user: { id: j.user.id, email: j.user.email ?? '' } };
}
const plainError = (j: any, fallback: string) => {
  const m = String(j?.msg || j?.error_description || j?.message || '').toLowerCase();
  if (m.includes('invalid login')) return 'That email and password do not match.';
  if (m.includes('already registered')) return 'That email already has an account. Try signing in.';
  if (m.includes('password') && m.includes('characters')) return 'Use a longer password (at least 8 characters).';
  if (m.includes('rate') || m.includes('too many')) return 'Too many tries. Wait a minute and try again.';
  return fallback;
};

export async function signUp(email: string, password: string): Promise<{ session?: Session; message?: string; error?: string }> {
  const r = await fetch(URL_ + '/auth/v1/signup', { method: 'POST', headers: head(), body: JSON.stringify({ email, password }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { error: plainError(j, 'Could not create the account. Try again.') };
  const s = toSession(j);
  if (s) {
    saveSession(s);
    return { session: s };
  }
  return { message: 'Check your email and click the confirmation link, then sign in.' };
}

export async function signIn(email: string, password: string): Promise<{ session?: Session; error?: string }> {
  const r = await fetch(URL_ + '/auth/v1/token?grant_type=password', { method: 'POST', headers: head(), body: JSON.stringify({ email, password }) });
  const j = await r.json().catch(() => ({}));
  const s = r.ok ? toSession(j) : null;
  if (!s) return { error: plainError(j, 'Could not sign in. Try again.') };
  saveSession(s);
  return { session: s };
}

export async function resetPassword(email: string): Promise<void> {
  await fetch(URL_ + '/auth/v1/recover', { method: 'POST', headers: head(), body: JSON.stringify({ email }) }).catch(() => undefined);
}

export async function signOut(s: Session | null): Promise<void> {
  saveSession(null);
  if (s) await fetch(URL_ + '/auth/v1/logout', { method: 'POST', headers: head(s.access_token) }).catch(() => undefined);
}

/** A token that is valid for at least another minute, refreshed if needed. Null means the person must sign in again. */
export async function freshSession(s: Session): Promise<Session | null> {
  if (s.expires_at - Math.floor(Date.now() / 1000) > 60) return s;
  const r = await fetch(URL_ + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: head(), body: JSON.stringify({ refresh_token: s.refresh_token }) });
  const n = r.ok ? toSession(await r.json().catch(() => null)) : null;
  if (!n) {
    saveSession(null);
    return null;
  }
  saveSession(n);
  return n;
}

export async function loadRemote(s: Session): Promise<{ state: unknown } | null | 'error'> {
  const r = await fetch(`${URL_}/rest/v1/app_state?select=state&user_id=eq.${encodeURIComponent(s.user.id)}`, { headers: head(s.access_token) }).catch(() => null);
  if (!r || !r.ok) return 'error';
  const rows = (await r.json().catch(() => [])) as { state: unknown }[];
  return rows[0] ? { state: rows[0].state } : null;
}

export async function saveRemote(s: Session, state: unknown): Promise<boolean> {
  const r = await fetch(URL_ + '/rest/v1/app_state?on_conflict=user_id', {
    method: 'POST',
    headers: { ...head(s.access_token), prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: s.user.id, state, updated_at: new Date().toISOString() }),
  }).catch(() => null);
  return !!r && r.ok;
}
