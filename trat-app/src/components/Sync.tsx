import { useEffect, useRef, useState } from 'react';
import { freshSession, loadRemote, saveRemote } from '../lib/auth';
import { useAuth } from '../lib/authctx';
import { normalizeStarted, useApp, type AppState } from '../lib/store';
import { cleanBackground } from '../lib/background';
import { cleanSender } from '../lib/outreach';

/** Keeps a signed-in person's data saved to their account and loads it on any device. Renders nothing. */
const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
export function pick(r: unknown): Partial<AppState> {
  if (!isObj(r)) return {};
  const o: Partial<AppState> = {};
  // Old saves (one copy per business) are migrated, and anything over the cap is clamped, before it reaches the app.
  if (isObj(r.started)) o.started = normalizeStarted(r.started);
  if (isObj(r.work)) o.work = r.work as AppState['work'];
  if (Array.isArray(r.audit)) o.audit = r.audit as AppState['audit'];
  if (Array.isArray(r.notes)) o.notes = r.notes as AppState['notes'];
  for (const k of ['plan', 'name', 'skill', 'autonomy'] as const) if (typeof r[k] === 'string') (o as any)[k] = r[k];
  for (const k of ['demo', 'paused'] as const) if (typeof r[k] === 'boolean') (o as any)[k] = r[k];
  for (const k of ['budget', 'spendCap'] as const) if (typeof r[k] === 'number') (o as any)[k] = r[k];
  if (isObj(r.tiers)) o.tiers = r.tiers as AppState['tiers'];
  if (typeof r.background === 'string') o.background = cleanBackground(r.background);
  if (typeof r.slide === 'boolean') o.slide = r.slide;
  if (isObj(r.sender)) o.sender = cleanSender(r.sender);
  return o;
}

export function Sync() {
  const { state, replaceState } = useApp();
  const auth = useAuth();
  const [ready, setReady] = useState(false);
  const sessionRef = useRef(auth.session);
  sessionRef.current = auth.session;
  const uid = auth.session?.user.id;

  useEffect(() => {
    setReady(false);
    const s0 = sessionRef.current;
    if (!auth.enabled || !s0) return;
    let cancelled = false;
    void (async () => {
      const s = await freshSession(s0);
      if (!s || cancelled) return;
      const r = await loadRemote(s);
      if (cancelled || r === 'error') return;
      if (r && r.state) replaceState(pick(r.state));
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
    // load once per signed-in person
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  useEffect(() => {
    const s0 = sessionRef.current;
    if (!ready || !s0) return;
    const t = window.setTimeout(() => {
      void (async () => {
        const s = await freshSession(s0);
        if (s) await saveRemote(s, state);
      })();
    }, 1500);
    return () => window.clearTimeout(t);
  }, [state, ready]);

  return null;
}
