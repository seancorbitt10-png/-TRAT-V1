import { useState } from 'react';
import { useApp } from '../lib/store';
import { clearLocal } from '../lib/photos';
import { useAuth } from '../lib/authctx';
import { deleteAccount } from '../lib/agent';

/** "Delete my account and data". Asks the person to type DELETE first. Signed in: the server deletes the account and
 *  everything saved for it. Not signed in: only this device holds data, so it is cleared here. */
export function DeleteAccount() {
  const { reset } = useApp();
  const { session, token, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const label = session ? 'Delete my account and data' : 'Delete my data on this device';

  const go = async () => {
    if (typed !== 'DELETE') return;
    setBusy(true);
    setMsg('');
    if (session) {
      const r = await deleteAccount(await token());
      if (!r.ok) {
        setBusy(false);
        setMsg(r.j.error === 'not_available' ? 'Account deletion is not available yet. Nothing was deleted.' : r.j.error === 'billing_cancel_failed' ? "I couldn't cancel your paid plan with Stripe, so nothing was deleted and nothing changed. Try again in a few minutes." : 'That did not work, so nothing was deleted. Please try again.');
        return;
      }
      await signOut();
    }
    await clearLocal();
    reset();
    setBusy(false);
    setOpen(false);
    setTyped('');
    setMsg(session ? 'Your account and data were deleted.' : 'The data on this device was deleted.');
  };

  return (
    <div className="flex flex-col gap-3">
      {!open ? (
        <div><button className="btn btn-danger" onClick={() => setOpen(true)}>{label}</button></div>
      ) : (
        <div className="tile flex max-w-[560px] flex-col gap-3 p-4" role="group" aria-label={label}>
          <p className="m-0">
            {session
              ? 'This deletes your account, your businesses, chats, drafts, connections and activity log. It cannot be undone.'
              : 'This deletes your businesses, chats and drafts on this device. It cannot be undone.'}
          </p>
          <label className="flex flex-col gap-1.5">
            <span className="font-bold">Type DELETE to confirm</span>
            <input className="field" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </label>
          <div className="flex flex-wrap gap-3">
            <button className="btn btn-danger" disabled={typed !== 'DELETE' || busy} onClick={() => void go()}>{busy ? 'Deleting…' : 'Yes, delete'}</button>
            <button className="btn" onClick={() => { setOpen(false); setTyped(''); }}>Cancel</button>
          </div>
        </div>
      )}
      {msg && <p className="m-0 font-bold" role="status" aria-live="polite">{msg}</p>}
    </div>
  );
}
