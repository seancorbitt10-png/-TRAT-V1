// Plain words for Supabase's sign-in answers, and reading the link that Supabase's emails send people back with.
// Kept apart from auth.ts so the node tests can load it.

/** Turns a Supabase auth error into a sentence a person can act on. */
export function plainAuthError(j: any, fallback: string): string {
  const code = String(j?.error_code || j?.code || '').toLowerCase();
  const m = String(j?.msg || j?.error_description || j?.message || j?.error || '').toLowerCase();
  if (code === 'email_not_confirmed' || m.includes('not confirmed')) return 'Confirm your email first. Open the link we emailed you, then sign in.';
  if (code === 'invalid_credentials' || m.includes('invalid login')) return 'No account matches that email and password. If you are new, choose Create account first.';
  if (code === 'user_already_exists' || m.includes('already registered')) return 'That email already has an account. Choose Sign in instead.';
  if (code === 'weak_password' || m.includes('weak') || m.includes('pwned')) return 'That password is too easy to guess. Pick a stronger one.';
  if (m.includes('password') && m.includes('characters')) return 'Use a longer password (at least 8 characters).';
  if (code === 'same_password' || m.includes('different from the old')) return 'Choose a password you have not used here before.';
  if (code === 'signup_disabled' || m.includes('signups not allowed')) return 'New accounts are switched off for this site right now.';
  if (code === 'email_address_invalid' || (m.includes('email') && m.includes('invalid'))) return 'That email address was refused. Use a real address you can open.';
  if (code === 'email_address_not_authorized' || m.includes('not authorized')) return 'This site can only send sign-in emails to its own team until a mail sender is set up, so no email went out.';
  if (code === 'over_email_send_rate_limit' || (m.includes('email') && m.includes('rate limit'))) return 'The site has sent its limit of sign-in emails for now, so no email went out. Try again in an hour.';
  if (code === 'over_request_rate_limit' || m.includes('only request this after')) return 'A reset email was just requested. Wait a minute, then try again.';
  if (code.includes('rate_limit') || m.includes('rate') || m.includes('too many')) return 'Too many tries. Wait a few minutes and try again.';
  if (m.includes('invalid api key') || m.includes('no api key')) return 'Sign-in is not set up correctly on this site yet.';
  return fallback;
}

/** With email confirmation on, Supabase answers a sign-up for an email that already has an account with a user that has no identities. */
export const isExistingAccount = (j: any) => Array.isArray(j?.identities) && j.identities.length === 0;

export type AuthReturn =
  | { kind: 'tokens'; access_token: string; refresh_token: string; expires_at: number; type: string }
  | { kind: 'error'; message: string }
  | null;

/** Reads the part after # when someone comes back from a Supabase email link. Null when it isn't one. */
export function readAuthReturn(hash: string, nowSec: number): AuthReturn {
  const raw = hash.replace(/^#\/?/, '');
  if (!/(^|&)(access_token|error_description|error)=/.test(raw)) return null;
  const p = new URLSearchParams(raw);
  const err = p.get('error_description') || p.get('error');
  if (err) {
    const code = (p.get('error_code') || '').toLowerCase();
    if (code === 'otp_expired' || /expired|invalid/i.test(err)) return { kind: 'error', message: 'That email link has expired or was already used. Sign in, or ask for a new link.' };
    return { kind: 'error', message: 'That email link did not work. Sign in, or ask for a new link.' };
  }
  const access_token = p.get('access_token') || '';
  const refresh_token = p.get('refresh_token') || '';
  if (!access_token || !refresh_token) return null;
  const at = Number(p.get('expires_at'));
  const inSec = Number(p.get('expires_in'));
  const expires_at = Number.isFinite(at) && at > 0 ? at : nowSec + (Number.isFinite(inSec) && inSec > 0 ? inSec : 3600);
  return { kind: 'tokens', access_token, refresh_token, expires_at, type: p.get('type') || '' };
}
