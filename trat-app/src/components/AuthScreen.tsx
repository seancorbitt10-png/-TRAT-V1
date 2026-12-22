import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { resetPassword, signedInHereBefore, signIn, signUp } from '../lib/auth';
import { useAuth } from '../lib/authctx';
import { LegalLinks } from '../pages/Legal';

type Mode = 'in' | 'up';

/** Shown instead of the app when sign-in is turned on and nobody is signed in. */
export function AuthScreen() {
  const { setSession, linkNote } = useAuth();
  const [mode, setMode] = useState<Mode>(() => (signedInHereBefore() || linkNote ? 'in' : 'up'));
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [age, setAge] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const switchTo = (m: Mode) => {
    setMode(m);
    setErr('');
    setMsg('');
  };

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
      else if ('message' in r && r.message) {
        // The account exists now and waits for the email link. Sign in is the next step.
        setMode('in');
        setPw('');
        setMsg(String(r.message));
      }
      if (r.session) setSession(r.session);
    } catch {
      setErr('Could not reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const note = msg || linkNote;
  return (
    <div className="grid min-h-full place-items-center p-4">
      <form className="glass w-full max-w-[420px] p-7" onSubmit={(ev) => { ev.preventDefault(); void submit(); }}>
        <h1 className="text-3xl font-black tracking-[-0.04em]">$TRAT</h1>
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-full border border-line p-1" role="tablist" aria-label="Create an account or sign in">
          {(['up', 'in'] as Mode[]).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} className={`btn !rounded-full ${mode === m ? 'pill-on' : ''}`} onClick={() => switchTo(m)}>
              {m === 'up' ? 'Create account' : 'Sign in'}
            </button>
          ))}
        </div>
        <p className="mt-4 text-muted">{mode === 'in' ? 'Sign in to pick up where you left off.' : 'New here? Make your account. Your shops and chats are saved to it.'}</p>
        <label className="mt-4 block"><span className="mb-1 block text-sm font-semibold">Email</span><input className="field w-full" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="mt-3 block">
          <span className="mb-1 block text-sm font-semibold">{mode === 'up' ? 'Choose a password (8 or more characters)' : 'Password'}</span>
          <span className="flex gap-2">
            <input className="field w-full" type={show ? 'text' : 'password'} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pw} onChange={(e) => setPw(e.target.value)} />
            <button type="button" className="btn shrink-0" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow(!show)}>
              {show ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
            </button>
          </span>
        </label>
        {mode === 'up' && (
          <label className="mt-4 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={age} onChange={(e) => setAge(e.target.checked)} /> <span>I am 13 or older.</span></label>
        )}
        {err && <p className="m-0 mt-4 text-sm font-semibold" role="alert" style={{ color: 'var(--neg, #ff6b6b)' }}>{err}</p>}
        {note && <p className="m-0 mt-4 text-sm font-semibold" role="status">{note}</p>}
        <button className="btn btn-primary mt-5 w-full" disabled={busy}>{busy ? 'One moment...' : mode === 'in' ? 'Sign in' : 'Create account'}</button>
        {mode === 'in' && (
          <div className="mt-4 text-sm">
            <button type="button" className="underline" onClick={() => { const e = email.trim(); if (!e) return setErr('Type your email first.'); setErr(''); setMsg('Sending…'); void resetPassword(e).then((r) => { if ('error' in r) { setMsg(''); setErr(r.error); } else setMsg('If that email has an account, a reset link is on its way. It can take a few minutes, and Gmail may add it to an earlier reset email in the same conversation.'); }); }}>Forgot password?</button>
          </div>
        )}
        <LegalLinks className="mt-5 border-t border-line pt-4 text-muted" />
      </form>
    </div>
  );
}
