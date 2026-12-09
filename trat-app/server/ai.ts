// Server-side AI call. This is the ONLY place that reads an API key. It runs on the server, never in the browser.
// Pure and dependency-free (uses fetch only) so node can test it with a fake provider. Erasable TypeScript only.
import { looksLikeSecret, SECRET_REPLY } from '../src/lib/helper.ts';

export interface Env {
  AI_PROVIDER?: string; // 'openai' (default) or 'anthropic'
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_MODEL?: string;
  MAX_OUTPUT_TOKENS?: string;
  DAILY_REQUEST_CAP?: string;
}
export interface ChatBody {
  message: string;
  history?: { role: 'user' | 'agent'; text: string }[];
  context?: { bizName?: string; stepTitle?: string; why?: string; directions?: string[]; faq?: { q: string; a: string }[] };
}
export interface Result {
  status: number;
  body: { reply?: string; error?: string };
}
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;

export const LIMITS = { message: 800, history: 6, historyText: 800, directions: 7, line: 200, faq: 5, faqText: 400, reply: 1500, perIp: 20, perIpWindowMs: 10 * 60 * 1000 };

export const SYSTEM_PROMPT = [
  'You are the helper inside Strat, an app that sets up and runs small online businesses for people.',
  'Help the person with the step they are on. Be brief and plain: a few short sentences or a short numbered list.',
  'Use the step details below as your source. If you are not sure, say so and point them to the numbered directions.',
  'Never ask for passwords, card numbers, API keys or tokens. If the person offers one, tell them not to share it.',
  'Do not give legal, tax, medical or financial advice, and do not predict or promise earnings. For those, say a licensed professional should answer, then return to the step.',
  'You cannot take actions yourself in this chat. Do not claim you sent, paid for or changed anything.',
].join('\n');

const clip = (s: unknown, n: number) => (typeof s === 'string' ? s.slice(0, n) : '');

/** Returns a clean body or an error string. Anything oversized or malformed is refused, not trimmed silently. */
export function parseBody(raw: unknown): ChatBody | string {
  if (!raw || typeof raw !== 'object') return 'bad_request';
  const b = raw as Record<string, any>;
  if (typeof b.message !== 'string' || !b.message.trim()) return 'bad_request';
  if (b.message.length > LIMITS.message) return 'too_long';
  const history = Array.isArray(b.history) ? b.history.slice(-LIMITS.history) : [];
  const cleanHistory: ChatBody['history'] = [];
  for (const h of history) {
    if (!h || (h.role !== 'user' && h.role !== 'agent') || typeof h.text !== 'string') return 'bad_request';
    cleanHistory.push({ role: h.role, text: clip(h.text, LIMITS.historyText) });
  }
  const c = b.context && typeof b.context === 'object' ? b.context : {};
  return {
    message: b.message.trim(),
    history: cleanHistory,
    context: {
      bizName: clip(c.bizName, 80),
      stepTitle: clip(c.stepTitle, 120),
      why: clip(c.why, 400),
      directions: Array.isArray(c.directions) ? c.directions.slice(0, LIMITS.directions).map((d: unknown) => clip(d, LIMITS.line)) : [],
      faq: Array.isArray(c.faq) ? c.faq.slice(0, LIMITS.faq).map((f: any) => ({ q: clip(f?.q, 200), a: clip(f?.a, LIMITS.faqText) })) : [],
    },
  };
}

export function contextText(c: NonNullable<ChatBody['context']>): string {
  const parts: string[] = [];
  if (c.bizName) parts.push(`Business: ${c.bizName}`);
  if (c.stepTitle) parts.push(`Current step: ${c.stepTitle}`);
  if (c.why) parts.push(`Why this step needs the person: ${c.why}`);
  if (c.directions?.length) parts.push('Directions:\n' + c.directions.map((d, i) => `${i + 1}. ${d}`).join('\n'));
  if (c.faq?.length) parts.push('Common questions:\n' + c.faq.map((f) => `Q: ${f.q}\nA: ${f.a}`).join('\n'));
  return parts.join('\n\n');
}

/** Removes anything that looks like a key from model output before it reaches the browser. */
export function scrubOutput(text: string): string {
  return text.replace(/\b(?:sk|pk|rk)-[A-Za-z0-9_\-]{8,}\b/g, '[removed]').replace(/\b[A-Za-z0-9_\-]{40,}\b/g, '[removed]').slice(0, LIMITS.reply);
}

// Best-effort limits kept in memory. On serverless they reset when an instance restarts, so they are a speed bump,
// not the real cap. The real cap is the spend limit set on the provider's dashboard.
const hits = new Map<string, number[]>();
let day = '';
let dayCount = 0;
export function resetLimits() {
  hits.clear();
  day = '';
  dayCount = 0;
}
function limited(ip: string, now: number, cap: number): boolean {
  const today = new Date(now).toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    dayCount = 0;
  }
  if (dayCount >= cap) return true;
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < LIMITS.perIpWindowMs);
  if (recent.length >= LIMITS.perIp) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  dayCount++;
  return false;
}

async function callProvider(env: Env, system: string, turns: { role: 'user' | 'assistant'; content: string }[], doFetch: Fetch): Promise<string | null> {
  const provider = (env.AI_PROVIDER || 'openai').toLowerCase();
  const maxOut = Math.min(Math.max(parseInt(env.MAX_OUTPUT_TOKENS || '400', 10) || 400, 50), 1000);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    if (provider === 'anthropic') {
      if (!env.ANTHROPIC_API_KEY || !env.ANTHROPIC_MODEL) return null;
      const r = await doFetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: env.ANTHROPIC_MODEL, max_tokens: maxOut, system, messages: turns }),
        signal: ctl.signal,
      });
      if (!r.ok) throw new Error('provider_' + r.status);
      const j = await r.json();
      return (j?.content ?? []).filter((p: any) => p?.type === 'text').map((p: any) => p.text).join('\n') || '';
    }
    if (provider !== 'openai') return null;
    if (!env.OPENAI_API_KEY || !env.OPENAI_MODEL) return null;
    const r = await doFetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.OPENAI_API_KEY },
      body: JSON.stringify({ model: env.OPENAI_MODEL, max_completion_tokens: maxOut, messages: [{ role: 'system', content: system }, ...turns] }),
      signal: ctl.signal,
    });
    if (!r.ok) throw new Error('provider_' + r.status);
    const j = await r.json();
    return j?.choices?.[0]?.message?.content ?? '';
  } finally {
    clearTimeout(timer);
  }
}

export async function handleChat(req: { method: string; ip: string; body: unknown; now?: number }, env: Env, doFetch: Fetch): Promise<Result> {
  if (req.method !== 'POST') return { status: 405, body: { error: 'method_not_allowed' } };
  const parsed = parseBody(req.body);
  if (typeof parsed === 'string') return { status: 400, body: { error: parsed } };
  // A pasted secret never leaves this server toward the provider, and is not stored.
  if (looksLikeSecret(parsed.message) || parsed.history?.some((h) => looksLikeSecret(h.text))) return { status: 200, body: { reply: SECRET_REPLY } };
  const cap = parseInt(env.DAILY_REQUEST_CAP || '300', 10) || 300;
  if (limited(req.ip || 'unknown', req.now ?? Date.now(), cap)) return { status: 429, body: { error: 'rate_limited' } };

  const system = SYSTEM_PROMPT + '\n\n--- Step details ---\n' + contextText(parsed.context ?? {});
  const turns = [
    ...(parsed.history ?? []).map((h) => ({ role: h.role === 'user' ? ('user' as const) : ('assistant' as const), content: h.text })),
    { role: 'user' as const, content: parsed.message },
  ];
  try {
    const out = await callProvider(env, system, turns, doFetch);
    if (out === null) return { status: 503, body: { error: 'not_configured' } };
    const reply = scrubOutput(out).trim();
    return reply ? { status: 200, body: { reply } } : { status: 502, body: { error: 'empty_reply' } };
  } catch {
    // Provider error text is never passed on: it can contain request details.
    return { status: 502, body: { error: 'upstream_error' } };
  }
}
