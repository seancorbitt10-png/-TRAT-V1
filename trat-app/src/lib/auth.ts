// Sign-in and saved data through Supabase, using its plain web addresses so no extra library is needed.
import { isExistingAccount, plainAuthError, readAuthReturn, type AuthReturn } from './authText';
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

const head = (token?: string) => ({ 'content-type': 'application/json', apikey: ANON, ...(token || !ANON.startsWith('sb_') ? { authorization: 'Bearer ' + (token || ANON) } : {}) });

/** For the few tables a signed-in person's browser reads itself. The database decides which rows are theirs. */
export const REST_URL = URL_ + '/rest/v1';
export const restHead = (token: string) => head(token);

export function loadSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    return s && s.access_token && s.refresh_token && s.user?.id ? (s as Session) : null;
  } catch {
    return null;
  }
}
const USED = 'trat.auth.used';
/** True once anyone has signed in on this device, so the sign-in screen can open on Sign in instead of Create account. */
export function signedInHereBefore(): boolean {
  try {
    return !!localStorage.getItem(USED) || !!localStorage.getItem(KEY);
  } catch {
    return false;
  }
}
function saveSession(s: Session | null) {
  try {
    if (s) localStorage.setItem(USED, '1');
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
/** Where Supabase's email links bring people back to: this site. */
const back = () => (typeof location !== 'undefined' ? '?redirect_to=' + encodeURIComponent(location.origin + '/') : '');

export async function signUp(email: string, password: string): Promise<{ session?: Session; message?: string; error?: string }> {
  const r = await fetch(URL_ + '/auth/v1/signup' + back(), { method: 'POST', headers: head(), body: JSON.stringify({ email, password }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { error: plainAuthError(j, 'Could not create the account. Try again.') };
  const s = toSession(j);
  if (s) {
    saveSession(s);
    return { session: s };
  }
  if (isExistingAccount(j?.user ?? j)) return { error: plainAuthError({ error_code: 'user_already_exists' }, '') };
  return { message: `Almost done. We emailed a link to ${email}. Open it to confirm your account, then sign in here.` };
}

export async function signIn(email: string, password: string): Promise<{ session?: Session; error?: string }> {
  const r = await fetch(URL_ + '/auth/v1/token?grant_type=password', { method: 'POST', headers: head(), body: JSON.stringify({ email, password }) });
  const j = await r.json().catch(() => ({}));
  const s = r.ok ? toSession(j) : null;
  if (!s) return { error: plainAuthError(j, 'Could not sign in. Try again.') };
  saveSession(s);
  return { session: s };
}

/** Asks Supabase to email a reset link. Says plainly when no email went out, instead of claiming one is on its way. */
export async function resetPassword(email: string): Promise<{ ok: true } | { error: string }> {
  const r = await fetch(URL_ + '/auth/v1/recover' + back(), { method: 'POST', headers: head(), body: JSON.stringify({ email }) }).catch(() => null);
  if (!r) return { error: 'Could not reach the sign-in service, so no email went out. Check your connection and try again.' };
  if (r.ok) return { ok: true };
  return { error: plainAuthError(await r.json().catch(() => ({})), 'The reset email could not be sent. Try again in a few minutes.') };
}

/** Sets a new password for the signed-in person, as after opening a reset link. */
export async function updatePassword(s: Session, password: string): Promise<{ ok: true } | { error: string }> {
  const r = await fetch(URL_ + '/auth/v1/user', { method: 'PUT', headers: head(s.access_token), body: JSON.stringify({ password }) }).catch(() => null);
  if (!r) return { error: 'Could not reach the sign-in service. Check your connection and try again.' };
  if (r.ok) return { ok: true };
  return { error: plainAuthError(await r.json().catch(() => ({})), 'Could not save the new password. Ask for a new reset link and try again.') };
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

/** The same row by way of our own server, for when the database lets no browser in (see handleState in server/account.ts). */
const viaServer = (s: Session, state?: unknown) =>
  fetch('/api/account?op=state', { method: state === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + s.access_token }, body: state === undefined ? undefined : JSON.stringify({ state }) }).catch(() => null);
const shutOut = (r: Response | null) => !!r && (r.status === 401 || r.status === 403 || r.status === 404);

export async function loadRemote(s: Session): Promise<{ state: unknown } | null | 'error'> {
  const r = await fetch(`${URL_}/rest/v1/app_state?select=state&user_id=eq.${encodeURIComponent(s.user.id)}`, { headers: head(s.access_token) }).catch(() => null);
  if (shutOut(r)) {
    const v = await viaServer(s);
    const j = v?.ok ? ((await v.json().catch(() => null)) as { state?: unknown } | null) : null;
    return !j || !('state' in j) ? 'error' : j.state ? { state: j.state } : null;
  }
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
  if (shutOut(r)) return !!(await viaServer(s, state))?.ok;
  return !!r && r.ok;
}

/**
 * When someone opens a Supabase email link (confirm the account, reset the password), they land here with their sign-in after the #.
 * takeEmailLink reads it and clears it from the address bar. Call it before the router starts, so the router never sees it.
 */
export function takeEmailLink(): AuthReturn {
  if (!AUTH_ENABLED || typeof location === 'undefined') return null;
  const ret = readAuthReturn(location.hash, Math.floor(Date.now() / 1000));
  if (ret) {
    try {
      history.replaceState(null, '', location.pathname + location.search + '#/');
    } catch {
      /* ignore */
    }
  }
  return ret;
}

/** Turns what takeEmailLink read into a saved session, or a plain message when the link didn't work. */
export async function finishEmailLink(ret: AuthReturn): Promise<{ session?: Session; error?: string } | null> {
  if (!ret) return null;
  if (ret.kind === 'error') return { error: ret.message };
  const r = await fetch(URL_ + '/auth/v1/user', { headers: head(ret.access_token) }).catch(() => null);
  const u = r && r.ok ? await r.json().catch(() => null) : null;
  const s = toSession({ ...ret, user: u });
  if (!s) return { error: 'That email link did not work. Sign in, or ask for a new link.' };
  saveSession(s);
  return { session: s };
}
