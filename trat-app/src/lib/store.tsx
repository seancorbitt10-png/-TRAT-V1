import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { PlanId, Skill } from '../types';
import { getBusiness } from './businesses';
import type { Note } from './run';
import { emptyWork, type Work } from './work';

export type Theme = 'dark' | 'light';
/** A business the person has started. Their progress lives in `work`. */
export interface Started { at: string; niche?: string }
export type Tier = 'ask' | 'auto';
export interface AuditEntry { at: string; text: string }
export interface ChatMsg { id: string; at: string; role: 'user' | 'agent'; text: string }
export interface AppState {
  theme: Theme;
  /** Demo mode fills the dashboard with sample numbers. Off shows what a brand-new user sees. */
  demo: boolean;
  plan: PlanId;
  name: string;
  skill: Skill;
  budget: number;
  autonomy: 'hands-on' | 'balanced' | 'hands-off';
  started: Record<string, Started>;
  /** Per business: finished tasks, the saved chat, drafts, and answers. This is the agent's memory. */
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
}

const KEY = 'trat.proto.v1';
const DEFAULT: AppState = {
  theme: 'dark',
  // Off by default: a new user sees only their own businesses, not made-up numbers. Settings has the switch.
  demo: false,
  plan: 'go',
  name: 'Sean',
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
};

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        ...DEFAULT,
        ...p,
        tiers: { ...DEFAULT.tiers, ...(p.tiers ?? {}) },
        audit: Array.isArray(p.audit) ? p.audit : [],
        notes: Array.isArray(p.notes) ? p.notes : [],
        chat: Array.isArray(p.chat) ? p.chat : [],
        started: p.started && typeof p.started === 'object' ? p.started : {},
        work: p.work && typeof p.work === 'object' ? p.work : {},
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
  start: (id: string, niche?: string) => void;
  stop: (id: string) => void;
  /** Change one business's work (tasks, chat, drafts). */
  patchWork: (id: string, fn: (w: Work) => Work) => void;
  /** Replace everything, used when saved data is loaded after sign-in. */
  replaceState: (s: Partial<AppState>) => void;
  /** Mark inbox notes as read. No argument marks all. */
  markRead: (ids?: string[]) => void;
  say: (role: ChatMsg['role'], text: string) => void;
  clearChat: () => void;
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

  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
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

  const start = useCallback(
    (id: string, niche?: string) =>
      setState((s) => {
        const b = getBusiness(id);
        if (!b || s.started[id]) return s;
        const now = new Date().toISOString();
        let w = s.work[id] ?? emptyWork();
        if (niche?.trim()) w = { ...w, answers: { ...w.answers, 'Who they want to serve': niche.trim().slice(0, 120) } };
        return withLog({ ...s, started: { ...s.started, [id]: { at: now, niche: niche?.trim() || undefined } }, work: { ...s.work, [id]: w } }, `Started ${b.name}.`);
      }),
    [],
  );

  const stop = useCallback(
    (id: string) =>
      setState((s) => {
        const next = { ...s.started };
        delete next[id];
        const work = { ...s.work };
        delete work[id];
        return withLog({ ...s, started: next, work, notes: s.notes.filter((n) => n.bizId !== id) }, `Removed ${getBusiness(id)?.name ?? id}.`);
      }),
    [],
  );

  const patchWork = useCallback(
    (id: string, fn: (w: Work) => Work) => setState((s) => ({ ...s, work: { ...s.work, [id]: fn(s.work[id] ?? emptyWork()) } })),
    [],
  );

  const replaceState = useCallback((p: Partial<AppState>) => setState((s) => ({ ...s, ...p })), []);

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
    () => ({ state, set, start, stop, patchWork, replaceState, markRead, say, clearChat, draft, setDraft, reset }),
    [state, set, start, stop, patchWork, replaceState, markRead, say, clearChat, draft, reset],
  );
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp must be used inside AppProvider');
  return c;
}
