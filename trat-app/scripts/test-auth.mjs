// Sign-up and sign-in: plain answers for each Supabase error, and reading the link Supabase emails people.
import { readFileSync } from 'node:fs';
import { isExistingAccount, plainAuthError, readAuthReturn } from '../src/lib/authText.ts';

let n = 0;
const ok = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } n++; };
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Supabase's real answers, as its auth server sends them.
ok(/No account matches/.test(plainAuthError({ error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 'x')), 'wrong email or password');
ok(/Create account/.test(plainAuthError({ error: 'invalid_grant', error_description: 'Invalid login credentials' }, 'x')), 'older answer shape points new people to Create account');
ok(/Confirm your email/.test(plainAuthError({ error_code: 'email_not_confirmed', msg: 'Email not confirmed' }, 'x')), 'unconfirmed email says so, not "do not match"');
ok(/Confirm your email/.test(plainAuthError({ error_description: 'Email not confirmed' }, 'x')), 'unconfirmed email, older shape');
ok(/already has an account/.test(plainAuthError({ code: 422, error_code: 'user_already_exists', msg: 'User already registered' }, 'x')), 'existing account');
ok(/too easy/.test(plainAuthError({ error_code: 'weak_password', msg: 'Password is known to be weak and easy to guess' }, 'x')), 'weak password');
ok(/longer password/.test(plainAuthError({ msg: 'Password should be at least 8 characters.' }, 'x')), 'short password');
ok(/switched off/.test(plainAuthError({ error_code: 'signup_disabled', msg: 'Signups not allowed for this instance' }, 'x')), 'sign-ups off');
ok(/refused/.test(plainAuthError({ error_code: 'email_address_invalid', msg: 'Email address "a@b.c" is invalid' }, 'x')), 'refused email');
ok(/Too many/.test(plainAuthError({ error_code: 'over_request_rate_limit_x', msg: 'too many requests' }, 'x')), 'rate limit');
ok(/not set up/.test(plainAuthError({ message: 'Invalid API key' }, 'x')), 'bad key');
ok(plainAuthError({}, 'fallback') === 'fallback', 'unknown answer uses the fallback');
ok(!/do not match/.test(plainAuthError({ error_code: 'email_not_confirmed' }, '')), 'never "do not match" for an unconfirmed email');

ok(isExistingAccount({ id: 'u', identities: [] }), 'confirmation on: existing email comes back with no identities');
ok(!isExistingAccount({ id: 'u', identities: [{ id: 'i' }] }), 'new account has an identity');
ok(!isExistingAccount({ id: 'u' }), 'no identities field is not a duplicate');

// Coming back from the email link.
const now = 1_800_000_000;
const t = readAuthReturn('#access_token=aaa&expires_at=1800003600&expires_in=3600&refresh_token=rrr&token_type=bearer&type=signup', now);
ok(t?.kind === 'tokens' && t.access_token === 'aaa' && t.refresh_token === 'rrr' && t.expires_at === 1800003600 && t.type === 'signup', 'confirm link read');
const t2 = readAuthReturn('#access_token=aaa&expires_in=600&refresh_token=rrr', now);
ok(t2?.kind === 'tokens' && t2.expires_at === now + 600, 'expiry from expires_in');
const e = readAuthReturn('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired', now);
ok(e?.kind === 'error' && /expired/.test(e.message) && !/access_denied/.test(e.message), 'expired link gives a plain message');
ok(readAuthReturn('#/shops', now) === null, 'a normal page is not an email link');
ok(readAuthReturn('', now) === null, 'empty is not an email link');
ok(readAuthReturn('#access_token=aaa', now) === null, 'no refresh token, not a sign-in');

// The screen itself.
const screen = read('../src/components/AuthScreen.tsx');
ok(/role="tablist"/.test(screen) && /Create account/.test(screen) && /Sign in/.test(screen), 'Create account and Sign in are both in plain view');
ok(/signedInHereBefore\(\)/.test(screen), 'a new device opens on Create account');
ok(/setMode\('in'\)/.test(screen), 'after sign-up, the screen moves to Sign in');
ok(/<PasswordField/.test(screen) && /Show password/.test(read('../src/components/PasswordField.tsx')), 'password can be shown to check for typos');
const authFile = read('../src/lib/auth.ts');
ok(/redirect_to=/.test(authFile), 'email links come back to this site');
const ctx = read('../src/lib/authctx.tsx');
ok(/^const emailLink = takeEmailLink\(\);/m.test(ctx), 'email link is read before the router starts');

// Password reset: the link lands on a page that asks for a new password.
{
  const r = readAuthReturn('#access_token=aaa&expires_in=3600&refresh_token=rrr&token_type=bearer&type=recovery', now);
  ok(r && r.kind === 'tokens' && r.type === 'recovery', 'a reset link is read as a reset');
  const { readFileSync } = await import('node:fs');
  const rd = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const ctx = rd('../src/lib/authctx.tsx');
  ok(/type === 'recovery'/.test(ctx) && /setRecovery\(true\)/.test(ctx), 'opening a reset link asks for a new password');
  ok(/recovery\) return <SetPassword \/>/.test(rd('../src/App.tsx')), 'the new-password screen comes before the app');
  const a = rd('../src/lib/auth.ts');
  ok(/auth\/v1\/user', \{ method: 'PUT'/.test(a), 'the new password is saved to the signed-in account');
  ok(/auth\/v1\/recover' \+ back\(\)/.test(a) && /redirect_to=/.test(a), 'reset emails point back to this site');
  ok(plainAuthError({ error_code: 'same_password' }, 'x').includes('not used here before'), 'same password explained');
}

// A reset email that didn't go out is said plainly.
{
  ok(/limit of sign-in emails/.test(plainAuthError({ error_code: 'over_email_send_rate_limit', msg: 'email rate limit exceeded' }, 'x')), 'email limit explained');
  ok(/Wait a minute/.test(plainAuthError({ code: 429, msg: 'For security purposes, you can only request this after 42 seconds.' }, 'x')), 'cooldown explained');
  ok(/no email went out/.test(plainAuthError({ error_code: 'email_address_not_authorized', msg: 'Email address not authorized' }, 'x')), 'team-only sender explained');
  const { readFileSync } = await import('node:fs');
  const scr = readFileSync(new URL('../src/components/AuthScreen.tsx', import.meta.url), 'utf8');
  ok(/'error' in r\) \{ setMsg\(''\); setErr\(r\.error\)/.test(scr), 'Forgot password shows the error instead of claiming an email was sent');
}

console.log(`auth: ${n} checks passed`);
