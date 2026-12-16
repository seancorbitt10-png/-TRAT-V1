import type { Business } from '../types';
import type { PlayTask } from './playbook';
import type { Msg } from './work';

/** How many recent chat turns go with each message. The server keeps the same number (AL.history). */
export const HISTORY_TURNS = 6;

/** Server answers the UI knows how to explain. */
export class AgentError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export function plainAgentError(code: string): string {
  switch (code) {
    case 'sign_in_required':
      return 'Please sign in again to keep working.';
    case 'rate_limited':
    case 'daily_limit':
      return "You've reached today's limit for the agent. Try again tomorrow, or come back later.";
    case 'limit_check_failed':
      return "I couldn't check today's usage, so I didn't send this to the AI. Try again in a minute.";
    case 'user_paused':
      return 'Your account is paused by your own kill switch. Turn it off in Settings to continue.';
    case 'paused':
      return 'The agent is paused right now. Nothing was changed.';
    case 'not_configured':
      return "The AI isn't connected yet, so I can't write this right now. The owner needs to finish setup.";
    case 'upstream_refused':
      return 'The AI service turned this request down because of a setup problem on our side. Nothing was changed. Try again later.';
    case 'upstream_busy':
      return 'The AI service is busy right now. Wait a minute and send your message again.';
    case 'timeout':
      return 'The AI took too long to answer, so I stopped waiting. Send your message again, or ask for something shorter.';
    case 'empty_reply':
      return 'The AI came back with an empty answer. Send your message again; if it keeps happening, ask for something shorter.';
    case 'network':
      return "I couldn't reach the server. Check your internet connection and try again.";
    case 'too_long':
      return 'That message is too long. Shorten it and try again.';
    case 'upstream_error':
      return 'The AI service had a problem and sent no answer. Nothing was changed. Try again in a moment.';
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
  p: { message: string; instruction?: string; history: Msg[]; b: Business; instance?: { name: string; niche?: string }; task?: PlayTask; answers: Record<string, string>; plan?: string[]; saved?: string[] },
): Promise<string> {
  const res = await fetch('/api/agent', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify({
      message: p.message,
      instruction: p.instruction,
      history: p.history.slice(-HISTORY_TURNS).map((m) => ({ role: m.role, text: m.text })),
      business: { name: p.b.name, sells: p.b.whatYouSell, how: p.b.howItMakesMoney, instance: p.instance?.name, niche: p.instance?.niche },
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
