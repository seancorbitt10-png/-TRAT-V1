import { useEffect, useRef, useState } from 'react';
import { useApp } from './store';

export const MCR_ID = 'missed-call-recovery';

/**
 * Where this person's shop list lives. The whole site runs on missed-call recovery, so nobody has to "start" it:
 * the first visit sets it up quietly. If several were started in the old design, the oldest one is used.
 * Returns '' for a moment while it is being set up, and failed when the old three-business limit is already full.
 */
export function useShopsHome(): { id: string; failed: boolean } {
  const { state, start } = useApp();
  const mine = Object.entries(state.started)
    .filter(([, i]) => i.bizId === MCR_ID)
    .sort((a, b) => a[1].at.localeCompare(b[1].at));
  const id = mine[0]?.[0] ?? '';
  // Remember which saved state we already tried, so a sign-in that loads older saved data gets one more try.
  const tried = useRef<unknown>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (id || tried.current === state.started) return;
    tried.current = state.started;
    setFailed(!start(MCR_ID));
  }, [id, start, state.started]);
  return { id, failed: !id && failed };
}
