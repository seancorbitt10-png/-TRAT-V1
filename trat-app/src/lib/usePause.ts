import { useCallback, useState } from 'react';
import { useApp } from './store';
import { useAuth } from './authctx';
import { setServerPause } from './agent';
import { cancelPendingActions } from './work';

/**
 * The person's kill switch. Works on this device at once (agent calls stop, waiting actions are cancelled) and, when
 * signed in, on the server too, so it also holds on other devices and blocks approvals there.
 */
export function usePause() {
  const { state, set, patchWork } = useApp();
  const { session, token } = useAuth();
  const [message, setMessage] = useState('');
  const pause = useCallback(
    async (v: boolean) => {
      set({ paused: v });
      if (v) for (const id of Object.keys(state.work)) patchWork(id, cancelPendingActions);
      if (!session) return setMessage(v ? 'Paused on this device.' : '');
      const r = await setServerPause(await token(), v);
      setMessage(r.ok ? (v ? 'Everything is paused, on every device. Actions that were waiting for approval were cancelled.' : 'Resumed.') : v ? 'Paused on this device, but the server could not be reached. Try again to pause it everywhere.' : 'Resumed on this device, but the server could not be reached.');
    },
    [set, patchWork, state.work, session, token],
  );
  return { paused: state.paused, pause, message };
}
