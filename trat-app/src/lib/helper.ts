// The chat helper. It answers questions about the step the user is on, using only the blueprint's own text.
// It is NOT an AI model. It matches the question to the step's FAQ and directions, and says so when it cannot answer.
// A live agent replaces `askAgent` later; the rest of the app does not change. Pure, so node can test it.
import type { Step } from '../types';
import { GATE_WHY, type RunPhase } from './run.ts';

export interface HelpContext {
  bizName?: string;
  /** The step the run is on, if any. */
  step?: Step;
  phase?: RunPhase;
}

const STOP = new Set('a an the and or but if then so to of in on at for with from by is are was were be been do does did can could would should will my me i you your we our it its this that these those what how why when where which who whom am not no yes just about into out up down any some more most very too also there here as than'.split(' '));

const words = (s: string): string[] =>
  s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));

/** Words that name a kind of question rather than its subject. They must not decide an FAQ match, or "how long will this take" would match every "how long" entry. */
const INTENT = new Set('long take time minutes fast cost much price pay charge fee why stuck help done finished error'.split(' '));
const subject = (s: string): string[] => words(s).filter((w) => !INTENT.has(w));

/** Long token-like strings, card-like digit runs and SSN shapes. People paste these by mistake. */
export function looksLikeSecret(text: string): boolean {
  if (/\b[A-Za-z0-9_\-.]{32,}\b/.test(text)) return true;
  if (/\b(?:\d[ -]?){13,19}\b/.test(text)) return true;
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(text)) return true;
  return false;
}

const SHARE_SECRET = /\b(send|give|share|paste|tell|type|enter)\b[^.?!]{0,40}\b(password|passcode|card number|credit card|cvv|ssn|social security)\b/i;

export const SECRET_REPLY =
  "Please don't put passwords, card numbers or API tokens in this chat, and I'll never need them. You enter those only on the platform's own website. If you already pasted a real token or password, delete or change it now.";

/** Score a question against an FAQ question by shared meaningful words. */
function overlap(a: string[], b: string[]): number {
  const set = new Set(b);
  return a.filter((w) => set.has(w)).length;
}

export function helperReply(text: string, ctx: HelpContext): string {
  const msg = text.trim();
  if (!msg) return 'Type a question about your current step and I will answer from its directions.';
  if (looksLikeSecret(msg) || SHARE_SECRET.test(msg)) return SECRET_REPLY;

  const lower = msg.toLowerCase();
  if (/^(hi|hello|hey|thanks|thank you|ok|okay)\b/.test(lower) && msg.length < 30) {
    return ctx.step && ctx.phase === 'waiting' ? `I'm here. You're on "${ctx.step.title}". Ask me anything about it.` : "I'm here. Ask me anything about your current step.";
  }

  const { step, phase } = ctx;
  if (!step) {
    return phase === 'complete'
      ? 'Every setup step for this business is done. Nothing is waiting on you.'
      : 'Nothing is running yet. Start a business and I can help with each step as it comes up.';
  }
  if (phase === 'working') {
    return `The agent is working on "${step.title}" and will notify you when it needs you. Nothing is waiting on you right now.`;
  }
  if (phase === 'paused') {
    return 'Your kill switch is on, so everything is paused. Turn it off in Settings to continue.';
  }

  // 1. FAQ match
  const qw = subject(msg);
  let best: { score: number; ratio: number; a: string } | null = null;
  for (const f of step.faq ?? []) {
    const fw = subject(f.q);
    if (fw.length === 0) continue;
    const score = overlap(qw, fw);
    const ratio = score / fw.length;
    if (!best || score > best.score || (score === best.score && ratio > best.ratio)) best = { score, ratio, a: f.a };
  }
  if (best && (best.score >= 2 || (best.score >= 1 && best.ratio >= 0.5))) return best.a;

  // 2. Simple intents about the current step
  if (/\b(done|finished|completed|did it|all set)\b/.test(lower)) {
    return `Great. Press "I did it" on the "${step.title}" card and the agent will pick up from there.`;
  }
  if (/\b(how long|how much time|minutes|how fast|time)\b/.test(lower)) {
    return `About ${step.minutes} minutes. ${step.note ?? ''}`.trim();
  }
  if (/\b(why|do it for me|can you do|can't you|cannot you|you do it)\b/.test(lower)) {
    return step.why ?? (step.gate ? GATE_WHY[step.gate] : 'This step needs you.');
  }
  if (step.gate === 'billing' && /\b(cost|price|how much|pay|charge|fee)\b/.test(lower)) {
    const hit = (step.faq ?? []).find((f) => /cost|much|price/i.test(f.q));
    if (hit) return hit.a;
  }
  if (/\b(stuck|confus|lost|help|error|can't find|cannot find|don't understand|not working|doesn't work)\b/.test(lower)) {
    const first = step.instructions[0];
    const qs = (step.faq ?? []).slice(0, 3).map((f) => `"${f.q}"`).join(', ');
    return `Let's take it one line at a time. Your first action is: ${first} Tell me what you see on screen and where you're stuck.${qs ? ` Common questions: ${qs}.` : ''}`;
  }

  // 3. Honest fallback
  return `I can't answer that from this step's directions yet. In this preview I only answer questions about "${step.title}": why it needs you, how long it takes, what to do, and common problems. Try rephrasing, or follow the numbered directions on the card.`;
}

/** The one door the chat bar uses. Swap the body for a live agent later. */
export async function askAgent(text: string, ctx: HelpContext): Promise<string> {
  return helperReply(text, ctx);
}
