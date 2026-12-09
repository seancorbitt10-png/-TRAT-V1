// The run engine. Pure functions only: no React, no storage, no clock except the one passed in.
// A "run" is one business a user started. Its steps go in order. $TRAT steps are done by the agent.
// A step marked `you` stops the run, sends a notification, and waits until the user says it is done.
// Kept free of runtime imports so node can test it directly (scripts/test-run.mjs).
import type { Gate, Step } from '../types';

export interface Run {
  at: string;
  /** Ids of finished steps, in the order they were finished. */
  done: string[];
  niche?: string;
  /** When the agent began the current $TRAT step. Lets the work survive a page reload. */
  workStartedAt?: string;
}

export type RunPhase = 'paused' | 'working' | 'waiting' | 'complete';

export interface RunView {
  phase: RunPhase;
  /** The step the run is on. Undefined when complete. */
  step?: Step;
  /** 1-based position of the current step, or total when complete. */
  position: number;
  total: number;
  /** Minutes of the user's own time still ahead. */
  yourMinutesLeft: number;
}

export interface Note {
  /** Stable per business and step, so the same handoff never appears twice. */
  id: string;
  at: string;
  bizId: string;
  stepId?: string;
  kind: 'handoff' | 'complete';
  title: string;
  body: string;
  read: boolean;
}

/** How long a simulated agent step takes in the preview build. A real agent replaces this. */
export const PREVIEW_AGENT_SECONDS = 3;

export const GATE_LABEL: Record<Gate, string> = {
  account: 'Account',
  billing: 'Payment',
  approval: 'Approval',
  info: 'Information',
};

/** Fallback reason when a step does not carry its own `why`. */
export const GATE_WHY: Record<Gate, string> = {
  account: 'Only you can create or connect an account in your name.',
  billing: 'Payments are yours. $TRAT never sees or stores your card.',
  approval: 'This goes out under your name, so you check it first.',
  info: 'Only you know this.',
};

export const nextStep = (steps: Step[], done: string[]): Step | undefined => steps.find((s) => !done.includes(s.id));

export function runView(steps: Step[], run: Run, paused: boolean): RunView {
  const step = nextStep(steps, run.done);
  const total = steps.length;
  const yourMinutesLeft = steps.filter((s) => s.who === 'you' && !run.done.includes(s.id)).reduce((n, s) => n + s.minutes, 0);
  const position = step ? steps.indexOf(step) + 1 : total;
  if (!step) return { phase: 'complete', position, total, yourMinutesLeft };
  if (paused) return { phase: 'paused', step, position, total, yourMinutesLeft };
  return { phase: step.who === 'trat' ? 'working' : 'waiting', step, position, total, yourMinutesLeft };
}

export function handoffNote(bizId: string, step: Step, now: string): Note {
  const why = step.why ?? (step.gate ? GATE_WHY[step.gate] : '');
  return {
    id: `${bizId}:${step.id}:handoff`,
    at: now,
    bizId,
    stepId: step.id,
    kind: 'handoff',
    title: `Your turn: ${step.title}`,
    body: `${why} About ${step.minutes} min.`.trim(),
    read: false,
  };
}

export function completeNote(bizId: string, bizName: string, now: string): Note {
  return {
    id: `${bizId}:complete`,
    at: now,
    bizId,
    kind: 'complete',
    title: `${bizName}: every setup step is done`,
    body: 'Nothing is waiting on you. Check the business page for what to do next.',
    read: false,
  };
}

/** Notes the run needs right now: a handoff if the user is up next, a completion if there is nothing left. */
function notesFor(bizId: string, bizName: string, steps: Step[], run: Run, now: string): Note[] {
  const step = nextStep(steps, run.done);
  if (!step) return [completeNote(bizId, bizName, now)];
  return step.who === 'you' ? [handoffNote(bizId, step, now)] : [];
}

/** Begin a run. The agent starts at once if the first step is its own. */
export function startRun(bizId: string, bizName: string, steps: Step[], now: string, niche?: string): { run: Run; notes: Note[] } {
  const run: Run = { at: now, done: [], niche };
  const first = nextStep(steps, run.done);
  if (first?.who === 'trat') run.workStartedAt = now;
  return { run, notes: notesFor(bizId, bizName, steps, run, now) };
}

/**
 * Finish the current step. Only the step the run is on can be finished, so a stale click or a double click
 * does nothing. Returns the same run object when nothing changed.
 */
export function completeStep(bizId: string, bizName: string, steps: Step[], run: Run, stepId: string, now: string): { run: Run; notes: Note[]; changed: boolean } {
  const cur = nextStep(steps, run.done);
  if (!cur || cur.id !== stepId) return { run, notes: [], changed: false };
  const next: Run = { ...run, done: [...run.done, stepId] };
  delete next.workStartedAt;
  const after = nextStep(steps, next.done);
  if (after?.who === 'trat') next.workStartedAt = now;
  return { run: next, notes: notesFor(bizId, bizName, steps, next, now), changed: true };
}

/** Take back the last finished step, for a mistaken click. Returns the same run when there is nothing to undo. */
export function undoLast(steps: Step[], run: Run, now: string): Run {
  if (run.done.length === 0) return run;
  const next: Run = { ...run, done: run.done.slice(0, -1) };
  delete next.workStartedAt;
  const cur = nextStep(steps, next.done);
  if (cur?.who === 'trat') next.workStartedAt = now;
  return next;
}

/** True when the agent's current step has had its time. Never true while paused or when the user is up. */
export function agentStepDue(steps: Step[], run: Run, paused: boolean, nowMs: number, seconds = PREVIEW_AGENT_SECONDS): Step | undefined {
  if (paused) return undefined;
  const cur = nextStep(steps, run.done);
  if (!cur || cur.who !== 'trat') return undefined;
  const started = run.workStartedAt ? Date.parse(run.workStartedAt) : NaN;
  // A run saved without a start time (older data) gets its time starting now, handled by the caller.
  if (Number.isNaN(started)) return undefined;
  return nowMs - started >= seconds * 1000 ? cur : undefined;
}

/** Give an agent step a start time if saved data lost it, so the run cannot sit on it forever. */
export function ensureWorkStart(steps: Step[], run: Run, now: string): Run {
  const cur = nextStep(steps, run.done);
  if (cur?.who === 'trat' && !run.workStartedAt) return { ...run, workStartedAt: now };
  return run;
}

/** Add notes, replacing any with the same id so a repeated handoff shows up as new and unread. Newest first, capped. */
export function mergeNotes(existing: Note[], incoming: Note[], cap = 60): Note[] {
  if (incoming.length === 0) return existing;
  const ids = new Set(incoming.map((n) => n.id));
  return [...incoming, ...existing.filter((n) => !ids.has(n.id))].slice(0, cap);
}
