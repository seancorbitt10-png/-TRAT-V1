// Talks to the AI provider. The only place that reads an API key, and it runs on the server. Erasable TypeScript only.
export interface Env {
  AI_PROVIDER?: string; // 'openai' (default) or 'anthropic'
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_MODEL?: string;
  MAX_OUTPUT_TOKENS?: string;
  DAILY_REQUEST_CAP?: string;
}
export interface Result {
  status: number;
  body: { reply?: string; error?: string };
}
export type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;

export async function callProvider(env: Env, system: string, turns: { role: 'user' | 'assistant'; content: string }[], doFetch: Fetch, maxOutOverride?: number): Promise<string | null> {
  const provider = (env.AI_PROVIDER || 'openai').toLowerCase();
  const maxOut = maxOutOverride ?? Math.min(Math.max(parseInt(env.MAX_OUTPUT_TOKENS || '400', 10) || 400, 50), 1000);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), maxOutOverride ? 55000 : 20000);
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
