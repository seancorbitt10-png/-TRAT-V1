import type { Business } from '../types';
import type { PlayTask } from './playbook';
import type { Msg } from './work';

/** Server answers the UI knows how to explain. */
export class AgentError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

export function plainAgentError(code: string): string {
  switch (code) {
    case 'sign_in_required':
      return 'Please sign in again to keep working.';
    case 'rate_limited':
    case 'daily_limit':
      return "You've reached today's limit for the agent. Try again tomorrow, or come back later.";
    case 'paused':
      return 'The agent is paused right now. Nothing was changed.';
    case 'not_configured':
      return "The AI isn't connected yet, so I can't write this right now. The owner needs to finish setup.";
    case 'too_long':
      return 'That message is too long. Shorten it and try again.';
    default:
      return 'Something went wrong on my side. Try again in a moment.';
  }
}

/** Directions for a task, taken from the blueprint steps it points to. */
export function taskDirections(b: Business, t: PlayTask): string[] {
  const out: string[] = [];
  for (const id of t.fromSteps ?? []) {
    const s = b.steps.find((x) => x.id === id);
    if (!s) continue;
    out.push(`${s.title}:`, ...s.instructions.map((l) => '- ' + l));
  }
  return out.slice(0, 12);
}

export async function askAgent(
  token: string,
  p: { message: string; instruction?: string; history: Msg[]; b: Business; task?: PlayTask; answers: Record<string, string>; plan?: string[]; saved?: string[] },
): Promise<string> {
  const res = await fetch('/api/agent', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify({
      message: p.message,
      instruction: p.instruction,
      history: p.history.slice(-10).map((m) => ({ role: m.role, text: m.text })),
      business: { name: p.b.name, sells: p.b.whatYouSell, how: p.b.howItMakesMoney },
      task: p.task ? { title: p.task.title, focus: p.task.focus, directions: taskDirections(p.b, p.task) } : undefined,
      answers: p.answers,
      plan: p.plan ?? [],
      saved: p.saved ?? [],
    }),
  }).catch(() => null);
  if (!res) throw new AgentError('network');
  const j = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
  if (!res.ok || !j.reply) throw new AgentError(j.error || 'failed');
  return j.reply;
}
