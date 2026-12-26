import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { PlanId, Skill } from '../types';
import { getBusiness } from './businesses';
import type { Note } from './run';
import { emptyWork, type Work } from './work';
import { cleanSender, emptySender, type Sender } from './outreach';
import { cleanBackground, DEFAULT_BACKGROUND } from './background';
import { addInstance, clampInstances, migrateStarted, STATE_VERSION, type Instance } from './instances';

/** One copy of a business the person has started, keyed by instance id. Its progress lives in `work` under the same id. */
export type Started = Instance;
const nameOf = (bizId: string) => getBusiness(bizId)?.name;
/** Brings saved "started" data from any version up to date, within the cap. Work, notes and chat keep their keys. */
export const normalizeStarted = (raw: unknown) => clampInstances(migrateStarted(raw, nameOf)).started;
export type Tier = 'ask' | 'auto';
export interface AuditEntry { at: string; text: string }
export interface ChatMsg { id: string; at: string; role: 'user' | 'agent'; text: string }
export interface AppState {
  /** Saved-state format, see lib/instances.ts. */
  v: number;
  /** Demo mode fills the dashboard with sample numbers. Off shows what a brand-new user sees. */
  demo: boolean;
  plan: PlanId;
  name: string;
  skill: Skill;
  budget: number;
  autonomy: 'hands-on' | 'balanced' | 'hands-off';
  /** Running copies, keyed by instance id. At most MAX_BUSINESSES. */
  started: Record<string, Started>;
  /** Per instance: finished tasks, the saved chat, drafts, and answers. This is the agent's memory. */
  work: Record<string, Work>;
  paused: boolean;
  /** Most $TRAT may spend on your behalf in a month. $0 means it can never spend. */
  spendCap: number;
  /** Per action type. Some types can never be set to auto; see lib/approvals.ts. */
  tiers: Record<string, Tier>;
  audit: AuditEntry[];
  /** Inbox. Handoffs and completions, newest first. */
  notes: Note[];
  /** The chat thread. Never holds anything but what the user typed and what the helper answered. */
  chat: ChatMsg[];
  /** Who cold emails come from: name, business, mailing address, reply-to and booking link. */
  sender: Sender;
  /** What is behind the panes: a built-in background, or "photo:" and the id of one of the person's photos. */
  background: string;
  /** The business cards on the dashboard move along by themselves. */
  slide: boolean;
}

const KEY = 'trat.proto.v1';
/** There is one look now, so an old light or dark choice is left behind. */
export function withoutLook<T extends Record<string, unknown>>(p: T): T {
  const { theme: _t, look: _l, ...rest } = p as Record<string, unknown>;
  return rest as T;
}
const DEFAULT: AppState = {
  v: STATE_VERSION,
  // Off by default: a new user sees only their own businesses, not made-up numbers. Settings has the switch.
  demo: false,
  plan: 'free',
  name: '',
  skill: 'novice',
  budget: 100,
  autonomy: 'balanced',
  started: {},
  work: {},
  paused: false,
  spendCap: 0,
  tiers: {},
  audit: [],
  notes: [],
  chat: [],
  sender: emptySender(),
  background: DEFAULT_BACKGROUND,
  slide: true,
};

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        ...DEFAULT,
        ...withoutLook(p),
        tiers: { ...DEFAULT.tiers, ...(p.tiers ?? {}) },
        audit: Array.isArray(p.audit) ? p.audit : [],
        notes: Array.isArray(p.notes) ? p.notes : [],
        chat: Array.isArray(p.chat) ? p.chat : [],
        v: STATE_VERSION,
        started: normalizeStarted(p.started),
        work: p.work && typeof p.work === 'object' ? p.work : {},
        sender: cleanSender(p.sender),
        background: cleanBackground(p.background),
        slide: p.slide !== false,
      };
    }
  } catch {
    /* storage can be unavailable or empty; fall back to defaults */
  }
  return DEFAULT;
}

interface Ctx {
  state: AppState;
  set: (patch: Partial<AppState>) => void;
  /** Starts a new copy of a business. Returns its instance id, or null at the cap. */
  start: (bizId: string, niche?: string) => (Instance & { id: string }) | null;
  /** Removes one copy and its chat, drafts and inbox notes. */
  stop: (instanceId: string) => void;
  /** Change one business's work (tasks, chat, drafts). */
  patchWork: (id: string, fn: (w: Work) => Work) => void;
  /** Replace everything, used when saved data is loaded after sign-in. */
  replaceState: (s: Partial<AppState>) => void;
  /** Mark inbox notes as read. No argument marks all. */
  markRead: (ids?: string[]) => void;
  say: (role: ChatMsg['role'], text: string) => void;
  clearChat: () => void;
  /** The business the dashboard and the message bar are on. Not saved: '' means the newest one. */
  active: string;
  setActive: (instanceId: string) => void;
  /** Text waiting in the chat box. Not saved. */
  draft: string;
  setDraft: (t: string) => void;
  reset: () => void;
}

const withLog = (s: AppState, text: string): AppState => ({ ...s, audit: [{ at: new Date().toISOString(), text }, ...s.audit].slice(0, 100) });
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(load);
  const [draft, setDraft] = useState('');
  const [active, setActive] = useState('');
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [state]);

  const set = useCallback(
    (patch: Partial<AppState>) =>
      setState((s) => {
        let next = { ...s, ...patch };
        if (patch.paused !== undefined && patch.paused !== s.paused) next = withLog(next, patch.paused ? 'Kill switch turned on. All actions paused.' : 'Kill switch turned off. Actions resumed.');
        if (patch.spendCap !== undefined && patch.spendCap !== s.spendCap) next = withLog(next, `Monthly spend cap set to $${patch.spendCap}.`);
        if (patch.autonomy !== undefined && patch.autonomy !== s.autonomy) next = withLog(next, `Hands-on setting changed to ${patch.autonomy}.`);
        return next;
      }),
    [],
  );

  const start = useCallback((bizId: string, niche?: string): (Instance & { id: string }) | null => {
    const b = getBusiness(bizId);
    if (!b) return null;
    const now = new Date().toISOString();
    const rid = Math.random().toString(36).slice(2, 8);
    const first = addInstance(stateRef.current.started, bizId, b.name, now, niche, () => rid);
    if ('error' in first) return null;
    setState((s) => {
      const r = addInstance(s.started, bizId, b.name, now, niche, () => rid);
      if ('error' in r) return s;
      let w = emptyWork();
      if (niche?.trim()) w = { ...w, answers: { ...w.answers, 'Who they want to serve': niche.trim().slice(0, 120) } };
      return withLog({ ...s, started: r.started, work: { ...s.work, [r.id]: w } }, `Started ${r.started[r.id].name}.`);
    });
    return { id: first.id, ...first.started[first.id] };
  }, []);

  const stop = useCallback(
    (id: string) =>
      setState((s) => {
        const next = { ...s.started };
        delete next[id];
        const work = { ...s.work };
        delete work[id];
        return withLog({ ...s, started: next, work, notes: s.notes.filter((n) => n.bizId !== id) }, `Removed ${s.started[id]?.name ?? id}.`);
      }),
    [],
  );

  const patchWork = useCallback(
    (id: string, fn: (w: Work) => Work) => setState((s) => ({ ...s, work: { ...s.work, [id]: fn(s.work[id] ?? emptyWork()) } })),
    [],
  );

  const replaceState = useCallback((p: Partial<AppState>) => setState((s) => ({ ...s, ...p, v: STATE_VERSION, started: p.started ? normalizeStarted(p.started) : s.started, sender: 'sender' in p ? cleanSender(p.sender) : s.sender })), []);

  const markRead = useCallback(
    (ids?: string[]) =>
      setState((s) => {
        if (!s.notes.some((n) => !n.read && (!ids || ids.includes(n.id)))) return s;
        return { ...s, notes: s.notes.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)) };
      }),
    [],
  );

  const say = useCallback(
    (role: ChatMsg['role'], text: string) =>
      setState((s) => ({ ...s, chat: [...s.chat, { id: uid(), at: new Date().toISOString(), role, text }].slice(-100) })),
    [],
  );
  const clearChat = useCallback(() => setState((s) => ({ ...s, chat: [] })), []);
  const reset = useCallback(() => setState(DEFAULT), []);

  // Browser alert for a new handoff, only if the user turned alerts on and the tab is in the background.
  const alerted = useRef<Set<string>>(new Set(state.notes.map((n) => `${n.id}@${n.at}`)));
  useEffect(() => {
    for (const n of state.notes) {
      const k = `${n.id}@${n.at}`;
      if (alerted.current.has(k)) continue;
      alerted.current.add(k);
      try {
        if (!n.read && typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) new Notification(n.title, { body: n.body });
      } catch {
        /* some browsers block this; the inbox still works */
      }
    }
  }, [state.notes]);

  const value = useMemo(
    () => ({ state, set, start, stop, patchWork, replaceState, markRead, say, clearChat, active, setActive, draft, setDraft, reset }),
    [state, set, start, stop, patchWork, replaceState, markRead, say, clearChat, active, draft, reset],
  );
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp must be used inside AppProvider');
  return c;
}
