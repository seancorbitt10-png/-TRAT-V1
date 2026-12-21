import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { updatePassword } from '../lib/auth';
import { useAuth } from '../lib/authctx';

/** Shown after someone opens a password reset link: they are signed in by the link, and choose a new password here. */
export function SetPassword() {
  const { session, endRecovery } = useAuth();
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const save = async () => {
    setErr('');
    if (pw.length < 8) return setErr('Use a password of at least 8 characters.');
    if (!session) return setErr('That reset link has run out. Ask for a new one from the sign-in screen.');
    setBusy(true);
    const r = await updatePassword(session, pw);
    setBusy(false);
    if ('error' in r) return setErr(r.error);
    endRecovery();
  };

  return (
    <div className="grid min-h-full place-items-center p-4">
      <form className="glass w-full max-w-[420px] p-7" onSubmit={(ev) => { ev.preventDefault(); void save(); }}>
        <h1 className="text-3xl font-black tracking-[-0.04em]">Choose a new password</h1>
        <p className="mt-4 text-muted">You opened a reset link for {session?.user.email || 'your account'}. Pick a new password to finish.</p>
        <label className="mt-4 block">
          <span className="mb-1 block text-sm font-semibold">New password (8 or more characters)</span>
          <span className="flex gap-2">
            <input className="field w-full" type={show ? 'text' : 'password'} autoComplete="new-password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} />
            <button type="button" className="btn shrink-0" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow(!show)}>
              {show ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
            </button>
          </span>
        </label>
        {err && <p className="m-0 mt-4 text-sm font-semibold" role="alert" style={{ color: 'var(--neg, #ff6b6b)' }}>{err}</p>}
        <button className="btn btn-primary mt-5 w-full" disabled={busy}>{busy ? 'One moment...' : 'Save new password'}</button>
      </form>
    </div>
  );
}
