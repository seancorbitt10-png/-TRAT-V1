import { useState } from 'react';
import { resetPassword, signIn, signUp } from '../lib/auth';
import { useAuth } from '../lib/authctx';
import { LegalLinks } from '../pages/Legal';

/** Shown instead of the app when sign-in is turned on and nobody is signed in. */
export function AuthScreen() {
  const { setSession } = useAuth();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [age, setAge] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr('');
    setMsg('');
    const e = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(e)) return setErr('Enter a valid email address.');
    if (pw.length < 8) return setErr('Use a password of at least 8 characters.');
    if (mode === 'up' && !age) return setErr('You need to be 13 or older to create an account.');
    setBusy(true);
    try {
      const r = mode === 'up' ? await signUp(e, pw) : await signIn(e, pw);
      if (r.error) setErr(r.error);
      else if ((r as { message?: string }).message) setMsg((r as { message?: string }).message ?? '');
      if (r.session) setSession(r.session);
    } catch {
      setErr('Could not reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-full place-items-center p-4">
      <form className="glass w-full max-w-[420px] p-7" onSubmit={(ev) => { ev.preventDefault(); void submit(); }}>
        <h1 className="text-3xl font-black tracking-[-0.04em]">$TRAT</h1>
        <p className="mt-2 text-muted">{mode === 'in' ? 'Sign in to pick up where you left off.' : 'Create your account. Your businesses and chats are saved to it.'}</p>
        <label className="mt-5 block"><span className="mb-1 block text-sm font-semibold">Email</span><input className="field w-full" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="mt-3 block"><span className="mb-1 block text-sm font-semibold">Password</span><input className="field w-full" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        {mode === 'up' && (
          <label className="mt-4 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={age} onChange={(e) => setAge(e.target.checked)} /> <span>I am 13 or older.</span></label>
        )}
        {err && <p className="m-0 mt-4 text-sm font-semibold" role="alert" style={{ color: 'var(--neg, #ff6b6b)' }}>{err}</p>}
        {msg && <p className="m-0 mt-4 text-sm font-semibold" role="status">{msg}</p>}
        <button className="btn btn-primary mt-5 w-full" disabled={busy}>{busy ? 'One moment...' : mode === 'in' ? 'Sign in' : 'Create account'}</button>
        <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm">
          <button type="button" className="underline" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setErr(''); setMsg(''); }}>{mode === 'in' ? 'Create an account' : 'I already have an account'}</button>
          {mode === 'in' && <button type="button" className="underline" onClick={() => { const e = email.trim(); if (!e) return setErr('Type your email first.'); void resetPassword(e).then(() => setMsg('If that email has an account, a reset link is on its way.')); }}>Forgot password?</button>}
        </div>
        <LegalLinks className="mt-5 border-t border-line pt-4 text-muted" />
      </form>
    </div>
  );
}
