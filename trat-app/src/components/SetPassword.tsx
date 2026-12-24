import { useState } from 'react';
import { updatePassword } from '../lib/auth';
import { useAuth } from '../lib/authctx';
import { PasswordField } from './PasswordField';
import { PublicShell, Sheet } from './PublicShell';

/** Shown after someone opens a password reset link: they are signed in by the link, and choose a new password here. */
export function SetPassword() {
  const { session, endRecovery } = useAuth();
  const [pw, setPw] = useState('');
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
    <PublicShell seed="password">
      <Sheet className="mx-auto max-w-[480px]">
        <form onSubmit={(ev) => { ev.preventDefault(); void save(); }}>
          <h1 className="text-[34px]">Choose a new password</h1>
          <p className="m-0 mb-6 mt-3 text-muted">For {session?.user.email || 'your account'}. You're signed in as soon as it's saved.</p>
          <PasswordField label="New password (8 or more characters)" value={pw} onChange={setPw} autoComplete="new-password" autoFocus />
          {err && <p className="m-0 mt-4 font-bold text-neg" role="alert">{err}</p>}
          <button className="btn btn-primary btn-lg mt-6 w-full" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
        </form>
      </Sheet>
    </PublicShell>
  );
}
