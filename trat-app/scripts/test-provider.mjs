// WS1: the live AI call. Empty replies from reasoning models, one bounded retry, timeouts, upstream refusals,
// malformed answers, usage logging without content, and /api/health. Mocked fetch only: no network, no keys.
import { handleAgent, resetAgentLimits, AL, ERROR_STATUS } from '../server/agent.ts';
import { callProvider, ProviderError, RETRY_HARD_MAX } from '../server/provider.ts';
import { health } from '../server/health.ts';
import { plainAgentError } from '../src/lib/agent.ts';
let n = 0;
const ok = (c, m) => { n++; if (!c) { console.error('FAIL:', m); process.exit(1); } };

const KEY = 'sk-test-PROVIDERKEY-0001';
const env = { AI_PROVIDER: 'openai', OPENAI_API_KEY: KEY, OPENAI_MODEL: 'gpt-6.2-sol', AGENT_ALLOW_ANONYMOUS: '1' };
const body = { message: 'Write my first sample issue please', history: [{ role: 'user', text: 'SECRET-USER-TEXT hello' }], business: { name: 'Newsletter management', sells: 'x', how: [] }, answers: { niche: 'PRIVATE-NICHE' }, plan: [], saved: [] };
const oa = (content, finish = 'stop', usage = { prompt_tokens: 900, completion_tokens: 1000, completion_tokens_details: { reasoning_tokens: 1000 }, prompt_tokens_details: { cached_tokens: 512 } }) =>
  ({ ok: true, status: 200, json: async () => ({ model: 'gpt-6.2-sol', choices: [{ message: { content }, finish_reason: finish }], usage }) });
const seq = (...rs) => { const calls = []; const f = async (url, init) => { calls.push(JSON.parse(init.body)); const r = rs[Math.min(calls.length - 1, rs.length - 1)]; return typeof r === 'function' ? r(url, init) : r; }; f.calls = calls; return f; };
const call = async (f, e = env) => { resetAgentLimits(); const logs = []; const r = await handleAgent({ method: 'POST', ip: '7.7.7.7', body }, e, f, { log: (l) => logs.push(l) }); return { r, logs, calls: f.calls }; };

// 1. reasoning-heavy: first reply empty with finish_reason length, retry succeeds
let f = seq(oa('', 'length'), oa('Here is your sample issue.'));
let { r, logs, calls } = await call(f);
ok(r.status === 200 && r.body.reply === 'Here is your sample issue.', 'empty-then-retry succeeds');
ok(calls.length === 2, 'exactly one retry');
ok(calls[0].max_completion_tokens === 1000 && calls[1].max_completion_tokens === RETRY_HARD_MAX, 'retry raises the cap to the bounded maximum');
ok(!('reasoning_effort' in calls[0]) && !('reasoning_effort' in calls[1]), 'no reasoning_effort unless configured');
ok(logs.length === 1 && logs[0].ok && logs[0].attempts === 2 && logs[0].reasoningTokens === 2000 && logs[0].outputTokens === 2000 && logs[0].cachedTokens === 1024 && logs[0].inputTokens === 1800, 'usage logged across both attempts');
ok(logs[0].model === 'gpt-6.2-sol' && typeof logs[0].latencyMs === 'number' && logs[0].finishReason === 'stop', 'model, latency and finish reason logged');
const logText = JSON.stringify(logs);
ok(!logText.includes('SECRET-USER-TEXT') && !logText.includes('PRIVATE-NICHE') && !logText.includes('sample issue') && !logText.includes(KEY), 'log has no message text, reply text or key');
ok(!('user' in logs[0]), 'no user hash when not signed in');

// 2. retry with configured lower effort and a custom cap
f = seq(oa('', 'length'), oa('ok'));
({ calls } = await call(f, { ...env, OPENAI_RETRY_REASONING_EFFORT: 'low', AGENT_RETRY_MAX_OUTPUT_TOKENS: '2500' }));
ok(calls[1].reasoning_effort === 'low' && calls[1].max_completion_tokens === 2500 && !('reasoning_effort' in calls[0]), 'retry effort and cap are configurable');
f = seq(oa('ok'));
({ calls } = await call(f, { ...env, OPENAI_REASONING_EFFORT: 'medium' }));
ok(calls[0].reasoning_effort === 'medium', 'effort can be set for every call');
f = seq(oa('', 'length'), oa('ok'));
({ calls } = await call(f, { ...env, AGENT_RETRY_MAX_OUTPUT_TOKENS: '99999' }));
ok(calls[1].max_completion_tokens === RETRY_HARD_MAX, 'retry cap never above the hard maximum');

// 3. empty twice: fails with empty_reply after one retry, never loops
f = seq(oa('', 'length'), oa('', 'length'), oa('never'));
({ r, logs, calls } = await call(f));
ok(r.status === 502 && r.body.error === 'empty_reply' && calls.length === 2, 'empty twice fails, no third call');
ok(logs[0].ok === false && logs[0].code === 'empty_reply' && logs[0].attempts === 2, 'failed call is still logged with usage');
// empty for another reason (not length): no retry
f = seq(oa('', 'stop'), oa('never'));
({ r, calls } = await call(f));
ok(r.body.error === 'empty_reply' && calls.length === 1, 'empty without length is not retried');

// 4. timeout: provider never answers; aborted within the budget
const hang = async (_u, init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted'))));
const t0 = Date.now();
({ r, logs } = await call(seq(hang), { ...env, AGENT_TIMEOUT_MS: '1000' }));
ok(r.status === 504 && r.body.error === 'timeout' && Date.now() - t0 < 3000, 'timeout returns 504 timeout quickly');
ok(logs[0].code === 'timeout' && logs[0].attempts === 0, 'timeout logged');

// 5. upstream refusals and errors: codes only, never provider text
const fail = (status, text = 'model gpt-6.2-sol does not exist, key ' + KEY) => ({ ok: false, status, json: async () => ({ error: { message: text } }) });
for (const [status, code] of [[400, 'upstream_refused'], [404, 'upstream_refused'], [401, 'upstream_refused'], [429, 'upstream_busy'], [500, 'upstream_error'], [503, 'upstream_error']]) {
  ({ r } = await call(seq(fail(status))));
  ok(r.body.error === code && r.status === ERROR_STATUS[code], `${status} maps to ${code}`);
  ok(!JSON.stringify(r.body).includes('does not exist') && !JSON.stringify(r.body).includes(KEY), `${status} leaks no provider text`);
}
// 6. malformed JSON from the provider
({ r } = await call(seq({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <'); } })));
ok(r.body.error === 'upstream_error' && r.status === 502, 'malformed JSON is upstream_error');
({ r } = await call(seq({ ok: true, status: 200, json: async () => 'just a string' })));
ok(r.body.error === 'upstream_error', 'non-object JSON is upstream_error');
({ r } = await call(seq({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: { parts: ['x'] } }, finish_reason: 'stop' }] }) })));
ok(r.body.error === 'empty_reply', 'non-string content is treated as empty');
// network failure
({ r } = await call(seq(async () => { throw new TypeError('fetch failed ' + KEY); })));
ok(r.body.error === 'upstream_error' && !JSON.stringify(r.body).includes(KEY), 'network failure hidden');

// 7. not configured: no provider call, no log noise
f = seq(oa('x'));
({ r, logs, calls } = await call(f, { AI_PROVIDER: 'openai', AGENT_ALLOW_ANONYMOUS: '1' }));
ok(r.status === 503 && r.body.error === 'not_configured' && calls.length === 0 && logs.length === 0, 'not configured: no call, no log');

// 8. signed-in calls carry a hashed user id, never the id itself
resetAgentLimits();
const authed = { ...env, SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon' };
const authFetch = async (url, init) => url.includes('/auth/v1/user') ? { ok: true, status: 200, json: async () => ({ id: 'user-uuid-1234' }) } : oa('fine');
const L = [];
r = await handleAgent({ method: 'POST', ip: '8.8.8.8', token: 'tok', body }, authed, authFetch, { log: (l) => L.push(l) });
ok(r.status === 200 && /^[0-9a-f]{16}$/.test(L[0].user) && !JSON.stringify(L).includes('user-uuid-1234'), 'user id hashed in logs');

// 9. anthropic cut-off reply also retries once
const an = (text, stop) => ({ ok: true, status: 200, json: async () => ({ content: text ? [{ type: 'text', text }] : [], stop_reason: stop, usage: { input_tokens: 10, output_tokens: 20 } }) });
f = seq(an('', 'max_tokens'), an('Claude answer', 'end_turn'));
({ r, calls } = await call(f, { AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'ak-x-12345678', ANTHROPIC_MODEL: 'c', AGENT_ALLOW_ANONYMOUS: '1' }));
ok(r.body.reply === 'Claude answer' && calls.length === 2 && calls[1].max_tokens === RETRY_HARD_MAX, 'anthropic retry');

// 10. smaller worst-case call: 6 history turns, static prompt first
ok(AL.history === 6, 'history limited to 6 turns');
f = seq(oa('ok'));
resetAgentLimits();
await handleAgent({ method: 'POST', ip: '1.2.3.4', body: { ...body, history: Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? 'agent' : 'user', text: 't' + i })) } }, env, f, { log: () => {} });
ok(f.calls[0].messages.length <= 1 + 6 + 1, 'at most 6 history turns sent');
ok(f.calls[0].messages[0].role === 'system' && f.calls[0].messages[0].content.startsWith('You are the agent inside $TRAT.'), 'static instructions come first');

// 11. direct provider contract
try { await callProvider({}, 's', [], seq(oa('x')), 100); ok(false, 'should throw'); } catch (e) { ok(e instanceof ProviderError && e.code === 'not_configured', 'callProvider throws not_configured'); }

// 12. health: booleans only
const h = health({ ...env, AGENT_PAUSED: '1', VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'a' });
ok(JSON.stringify(h) === JSON.stringify({ ok: true, aiConfigured: true, paused: true, supabaseConfigured: true }), 'health shape');
ok(Object.values(h).every((v) => typeof v === 'boolean'), 'health values are booleans');
ok(!JSON.stringify(h).includes('gpt') && !JSON.stringify(h).includes(KEY), 'health leaks no values');
ok(JSON.stringify(health({})) === JSON.stringify({ ok: true, aiConfigured: false, paused: false, supabaseConfigured: false }), 'health when nothing is set');

// 13. every code has a plain message in the browser
for (const c of Object.keys(ERROR_STATUS)) ok(plainAgentError(c) !== plainAgentError('something-unknown') || c === 'upstream_error', `plain message for ${c}`);
ok(!/sorry/i.test(Object.keys(ERROR_STATUS).map(plainAgentError).join(' ')), 'messages say what happened, no vague apologies');
console.log(`provider ok: ${n} checks`);
