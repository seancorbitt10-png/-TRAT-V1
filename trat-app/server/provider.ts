// Talks to the AI provider. The only place that reads an API key, and it runs on the server. Erasable TypeScript only.
export interface Env {
  AI_PROVIDER?: string; // 'openai' (default) or 'anthropic'
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  /** Optional. Sent as reasoning_effort on every OpenAI call when set (for example "low"). Leave unset if the model does not support it. */
  OPENAI_REASONING_EFFORT?: string;
  /** Optional. Sent as reasoning_effort only on the one retry after an empty, cut-off reply. Unset = not sent. */
  OPENAI_RETRY_REASONING_EFFORT?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_MODEL?: string;
  /** Output cap for the single retry after an empty reply that ran out of tokens. Default 4000, never above RETRY_HARD_MAX. */
  AGENT_RETRY_MAX_OUTPUT_TOKENS?: string;
  /** Whole-request time budget in ms, both attempts together. Default 50000 (Vercel stops the function at 60 s). */
  AGENT_TIMEOUT_MS?: string;
}
export interface Result {
  status: number;
  body: { reply?: string; error?: string; actions?: unknown[]; alert?: { urgent: boolean; summary: string }; [extra: string]: unknown };
}
export type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;
/** image: a JPEG as a data address, sent along with the words of a turn. */
export type Turn = { role: 'user' | 'assistant'; content: string; image?: string };
const openaiTurn = ({ role, content, image }: Turn) => ({ role, content: image ? [{ type: 'text', text: content }, { type: 'image_url', image_url: { url: image, detail: 'high' } }] : content });
const anthropicTurn = ({ role, content, image }: Turn) => ({ role, content: image ? [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image.slice(image.indexOf(',') + 1) } }, { type: 'text', text: content }] : content });

/** Codes the agent endpoint can return for a provider problem. None of them carries provider text. */
export type ProviderErrorCode = 'not_configured' | 'upstream_refused' | 'upstream_busy' | 'timeout' | 'empty_reply' | 'upstream_error';
export class ProviderError extends Error {
  code: ProviderErrorCode;
  httpStatus: number;
  constructor(code: ProviderErrorCode, httpStatus = 0) {
    super(code);
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export interface Usage {
  provider: string;
  model: string;
  /** Tokens sent, including cached ones. */
  inputTokens: number;
  outputTokens: number;
  /** Hidden reasoning tokens counted inside outputTokens, when the provider reports them. */
  reasoningTokens: number;
  cachedTokens: number;
  finishReason: string;
}
export type Attempt = Usage & { latencyMs: number; status: number };
export interface ProviderReply {
  text: string;
  /** One entry per attempt (1 or 2). */
  attempts: Attempt[];
}

export const RETRY_HARD_MAX = 4000;
const int = (v: string | undefined, d: number, lo: number, hi: number) => Math.min(Math.max(parseInt(v ?? '', 10) || d, lo), hi);

/** Whether the server has what it needs to call the AI. Booleans only; used by /api/health. */
export function aiConfigured(env: Env): boolean {
  const p = (env.AI_PROVIDER || 'openai').toLowerCase();
  if (p === 'anthropic') return !!(env.ANTHROPIC_API_KEY && env.ANTHROPIC_MODEL);
  if (p === 'openai') return !!(env.OPENAI_API_KEY && env.OPENAI_MODEL);
  return false;
}

function statusError(s: number): ProviderError {
  if (s === 429) return new ProviderError('upstream_busy', s);
  if (s >= 400 && s < 500) return new ProviderError('upstream_refused', s); // bad model name, bad parameter, bad key
  return new ProviderError('upstream_error', s);
}

async function attempt(env: Env, system: string, turns: Turn[], doFetch: Fetch, maxOut: number, effort: string | undefined, ms: number, now: () => number): Promise<{ text: string; usage: Attempt }> {
  const provider = (env.AI_PROVIDER || 'openai').toLowerCase();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), Math.max(ms, 1));
  const t0 = now();
  try {
    let r;
    try {
      if (provider === 'anthropic') {
        r = await doFetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01' },
          body: JSON.stringify({ model: env.ANTHROPIC_MODEL, max_tokens: maxOut, system, messages: turns.map(anthropicTurn) }),
          signal: ctl.signal,
        });
      } else {
        // The static instructions are the first message, so the provider can reuse its cache for that prefix.
        const req: Record<string, unknown> = { model: env.OPENAI_MODEL, max_completion_tokens: maxOut, messages: [{ role: 'system', content: system }, ...turns.map(openaiTurn)] };
        if (effort) req.reasoning_effort = effort;
        r = await doFetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.OPENAI_API_KEY },
          body: JSON.stringify(req),
          signal: ctl.signal,
        });
      }
    } catch {
      throw new ProviderError(ctl.signal.aborted ? 'timeout' : 'upstream_error');
    }
    if (!r.ok) throw statusError(r.status);
    let j: any;
    try {
      j = await r.json();
    } catch {
      throw new ProviderError(ctl.signal.aborted ? 'timeout' : 'upstream_error', r.status);
    }
    if (!j || typeof j !== 'object') throw new ProviderError('upstream_error', r.status);
    let text: string;
    let u: Usage;
    if (provider === 'anthropic') {
      text = Array.isArray(j.content) ? j.content.filter((p: any) => p?.type === 'text' && typeof p.text === 'string').map((p: any) => p.text).join('\n') : '';
      const stop = String(j.stop_reason ?? '');
      u = { provider, model: String(j.model ?? env.ANTHROPIC_MODEL ?? ''), inputTokens: +j.usage?.input_tokens || 0, outputTokens: +j.usage?.output_tokens || 0, reasoningTokens: 0, cachedTokens: +j.usage?.cache_read_input_tokens || 0, finishReason: stop === 'max_tokens' ? 'length' : stop };
    } else {
      const c = j.choices?.[0];
      const content = c?.message?.content;
      text = typeof content === 'string' ? content : '';
      u = {
        provider,
        model: String(j.model ?? env.OPENAI_MODEL ?? ''),
        inputTokens: +j.usage?.prompt_tokens || 0,
        outputTokens: +j.usage?.completion_tokens || 0,
        reasoningTokens: +j.usage?.completion_tokens_details?.reasoning_tokens || 0,
        cachedTokens: +j.usage?.prompt_tokens_details?.cached_tokens || 0,
        finishReason: String(c?.finish_reason ?? ''),
      };
    }
    return { text, usage: { ...u, latencyMs: now() - t0, status: r.status } };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Calls the provider once, and at most once more if the reply came back empty because the output cap ran out
 * (reasoning models spend hidden tokens against max_completion_tokens). Throws ProviderError on any failure.
 * `onAttempt` sees usage for every attempt that got an answer, so cost can be measured.
 */
export async function callProvider(
  env: Env,
  system: string,
  turns: Turn[],
  doFetch: Fetch,
  maxOut: number,
  opts: { onAttempt?: (a: Attempt) => void; now?: () => number } = {},
): Promise<ProviderReply> {
  if (!aiConfigured(env)) throw new ProviderError('not_configured');
  const now = opts.now ?? Date.now;
  const budget = int(env.AGENT_TIMEOUT_MS, 50000, 1000, 58000);
  const deadline = now() + budget;
  const isOpenAI = (env.AI_PROVIDER || 'openai').toLowerCase() === 'openai';
  const attempts: Attempt[] = [];

  // First attempt gets most of the time, but leaves room for one retry.
  const first = await attempt(env, system, turns, doFetch, maxOut, isOpenAI ? env.OPENAI_REASONING_EFFORT || undefined : undefined, Math.min(budget * 0.75, deadline - now()), now);
  attempts.push(first.usage);
  opts.onAttempt?.(first.usage);
  if (first.text.trim()) return { text: first.text, attempts };
  if (first.usage.finishReason !== 'length') throw new ProviderError('empty_reply');

  // Empty because the cap ran out: retry exactly once with a higher cap (and a lower effort, if configured). Never loops.
  const remaining = deadline - now();
  if (remaining < 3000) throw new ProviderError('empty_reply');
  const retryCap = Math.min(Math.max(maxOut + 1, int(env.AGENT_RETRY_MAX_OUTPUT_TOKENS, RETRY_HARD_MAX, 200, RETRY_HARD_MAX)), RETRY_HARD_MAX);
  const effort = isOpenAI ? env.OPENAI_RETRY_REASONING_EFFORT || env.OPENAI_REASONING_EFFORT || undefined : undefined;
  const second = await attempt(env, system, turns, doFetch, retryCap, effort, remaining, now);
  attempts.push(second.usage);
  opts.onAttempt?.(second.usage);
  if (second.text.trim()) return { text: second.text, attempts };
  throw new ProviderError('empty_reply');
}
