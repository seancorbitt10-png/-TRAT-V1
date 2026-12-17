// What a person has done in one business: tasks finished, the saved chat, and the drafts the agent made. Pure functions, erasable TypeScript.
export interface Btn {
  label: string;
  /** task:<taskId>  |  action:<taskId>.<actionId> */
  ref: string;
}
export interface Msg {
  id: string;
  at: string;
  role: 'user' | 'agent';
  text: string;
  buttons?: Btn[];
  /** Small line under the message, for example where a draft was saved. */
  note?: string;
}
export interface Artifact {
  id: string;
  at: string;
  taskId: string;
  title: string;
  body: string;
  /** approved only means the person reviewed it. Strat sends nothing by itself. */
  status: 'draft' | 'approved';
}
/** An action the agent proposed on a connected platform. It runs only if the person presses Approve. */
export interface ActionCard {
  id: string;
  at: string;
  provider: string;
  action: string;
  label: string;
  summary: string;
  input: Record<string, unknown>;
  customerFacing: boolean;
  status: 'pending' | 'working' | 'executed' | 'rejected' | 'failed' | 'cancelled';
  /** Plain words on what happened, after approval or rejection. */
  outcome?: string;
}
import type { Shop } from './shops.ts';
export interface Work {
  done: string[];
  focus?: string;
  thread: Msg[];
  artifacts: Artifact[];
  answers: Record<string, string>;
  actions?: ActionCard[];
  /** Missed-call recovery: the shops this copy is working with. */
  shops?: Shop[];
}
interface TaskLike {
  id: string;
  title: string;
}

export const emptyWork = (): Work => ({ done: [], thread: [], artifacts: [], answers: {} });
export const wid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export function progress(tasks: TaskLike[], w: Work): { done: number; total: number; pct: number } {
  const total = tasks.length;
  const done = tasks.filter((t) => w.done.includes(t.id)).length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

export const nextTask = <T extends TaskLike>(tasks: T[], w: Work): T | undefined => tasks.find((t) => !w.done.includes(t.id));

/** The first message in a business chat: the numbered plan, each step a button. Written by the app, not the AI. */
export function openingMessage(intro: string, tasks: TaskLike[], now: string): Msg {
  return {
    id: wid(),
    at: now,
    role: 'agent',
    text: intro + '\n\n' + tasks.map((t, i) => `${i + 1}. ${t.title}`).join('\n'),
    buttons: tasks.map((t, i) => ({ label: `${i + 1}. ${t.title}`, ref: 'task:' + t.id })),
  };
}

export function parseRef(ref: string): { kind: 'task' | 'action'; taskId: string; actionId?: string } | null {
  const m = /^(task|action):([\w-]+)(?:\.([\w-]+))?$/.exec(ref);
  if (!m) return null;
  if (m[1] === 'action' && !m[3]) return null;
  return { kind: m[1] as 'task' | 'action', taskId: m[2], actionId: m[3] };
}

export function toggleDone(w: Work, taskId: string): Work {
  return { ...w, done: w.done.includes(taskId) ? w.done.filter((x) => x !== taskId) : [...w.done, taskId] };
}

export function addMsg(w: Work, m: Omit<Msg, 'id' | 'at'>, now: string): Work {
  return { ...w, thread: [...w.thread, { ...m, id: wid(), at: now }].slice(-200) };
}

export function addArtifact(w: Work, a: { taskId: string; title: string; body: string }, now: string): Work {
  return { ...w, artifacts: [{ id: wid(), at: now, status: 'draft' as const, ...a }, ...w.artifacts].slice(0, 100) };
}

export const setArtifactStatus = (w: Work, id: string, status: Artifact['status']): Work => ({ ...w, artifacts: w.artifacts.map((a) => (a.id === id ? { ...a, status } : a)) });
export const removeArtifact = (w: Work, id: string): Work => ({ ...w, artifacts: w.artifacts.filter((a) => a.id !== id) });
export const editArtifact = (w: Work, id: string, body: string): Work => ({ ...w, artifacts: w.artifacts.map((a) => (a.id === id ? { ...a, body: body.slice(0, 12000), status: 'draft' as const } : a)) });

/** Adds proposed actions. Keeps the newest 30. */
export function addActions(w: Work, cards: Omit<ActionCard, 'at' | 'status'>[], now: string): Work {
  if (!cards.length) return w;
  const known = new Set((w.actions ?? []).map((a) => a.id));
  const add = cards.filter((c) => !known.has(c.id) && (known.add(c.id), true)).map((c) => ({ ...c, at: now, status: 'pending' as const }));
  return { ...w, actions: [...(w.actions ?? []), ...add].slice(-30) };
}
export const setActionStatus = (w: Work, id: string, status: ActionCard['status'], outcome?: string): Work => ({
  ...w,
  actions: (w.actions ?? []).map((a) => (a.id === id ? { ...a, status, ...(outcome !== undefined ? { outcome } : {}) } : a)),
});
/** Pausing cancels every action still waiting, on this device too. */
export const cancelPendingActions = (w: Work): Work => (w.actions?.some((a) => a.status === 'pending') ? { ...w, actions: w.actions.map((a) => (a.status === 'pending' ? { ...a, status: 'cancelled' as const, outcome: 'Cancelled by your kill switch.' } : a)) } : w);

/** Merge a loaded copy from the server into what is local. Remote wins per business; local-only businesses are kept. */
export function mergeWork(local: Record<string, Work>, remote: Record<string, Work>): Record<string, Work> {
  return { ...local, ...remote };
}

/** The agent puts finished deliverables in <<<DRAFT: Title>>> ... <<<END>>> blocks. Pull them out; what is left is the chat text. */
export function splitDrafts(reply: string): { text: string; drafts: { title: string; body: string }[] } {
  const drafts: { title: string; body: string }[] = [];
  // A title cannot hold < or >, so a broken or nested marker never becomes part of a title. An empty title becomes "Draft".
  const re = /<<<DRAFT:([^<>\n]{0,80}?)>>>\s*([\s\S]*?)(?:<<<END>>>|$)/g;
  let text = reply.replace(re, (_m, title: string, body: string) => {
    const b = body.trim();
    if (b) drafts.push({ title: title.trim() || 'Draft', body: b });
    return '';
  });
  // Removing one marker can join the pieces of another ("<<<<<<END>>>>>>"), so repeat until none is left.
  for (let i = 0; i < 20 && text.includes('<<<END>>>'); i++) text = text.replace(/<<<END>>>/g, '');
  text = text.replace(/<<<END>>>/g, '').replace(/\n{3,}/g, '\n\n').trim();
  return { text, drafts: drafts.slice(0, 6) };
}
