import type { HelpContext } from './helper';
import type { ChatMsg } from './store';

/** On only in a build made with VITE_LIVE_AI=1, after the server function and its key exist. Otherwise the rule-based helper answers. */
export const LIVE_AI = import.meta.env.VITE_LIVE_AI === '1';

/** Asks the server function. It never sees or sends a key: the key lives only on the server. Throws on any failure so the caller can fall back. */
export async function askLive(text: string, history: ChatMsg[], ctx: HelpContext): Promise<string> {
  const step = ctx.step;
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      message: text,
      history: history.slice(-6).map((m) => ({ role: m.role, text: m.text })),
      context: step ? { bizName: ctx.bizName, stepTitle: step.title, why: step.why, directions: step.instructions, faq: step.faq } : { bizName: ctx.bizName },
    }),
  });
  if (!res.ok) throw new Error('live_' + res.status);
  const j = (await res.json()) as { reply?: string };
  if (!j.reply) throw new Error('live_empty');
  return j.reply;
}
