// WS2: hard daily allowance that survives serverless. Mocked Supabase RPC; no network, no keys.
import { handleAgent, resetAgentLimits } from '../server/agent.ts';
import { dailyCap, memoryUsage, supabaseUsage, usageStore, serviceConfig } from '../server/usage.ts';
import { PLAN_DAILY_CALLS, PLAN_FEE, WORST_CALL_USD, MARGIN_FLOOR } from '../src/lib/pricing.ts';
import { readFileSync } from 'node:fs';
let n = 0;
const ok = (c, m) => { n++; if (!c) { console.error('FAIL:', m); process.exit(1); } };

const SERVICE = 'service-role-TEST-KEY-do-not-leak';
const base = { AI_PROVIDER: 'openai', OPENAI_API_KEY: 'sk-test-12345678', OPENAI_MODEL: 'm', SUPABASE_URL: 'https://db.supabase.co', SUPABASE_ANON_KEY: 'anon' };
const env = { ...base, SUPABASE_SERVICE_ROLE_KEY: SERVICE };
const body = { message: 'Draft the offer', history: [], business: { name: 'Newsletter management', sells: '', how: [] }, answers: {}, plan: [], saved: [] };

/** A fake database: atomic like Postgres (the check and the increment happen together), with a delay so calls overlap. */
function fakeDb({ plan = 'go', paused = false, rpcStatus = 200, profileStatus = 200, delay = 5 } = {}) {
  const db = { calls: 0, inT: 0, outT: 0, provider: 0, rpcs: [], headers: [] };
  db.fetch = async (url, init) => {
    if (url.includes('/auth/v1/user')) return { ok: true, status: 200, json: async () => ({ id: 'user-1' }) };
    if (url.includes('/rest/v1/profiles')) { db.headers.push(init.headers); return { ok: profileStatus === 200, status: profileStatus, json: async () => (plan ? [{ plan, paused }] : []) }; }
    if (url.includes('/rest/v1/rpc/increment_usage')) {
      db.headers.push(init.headers);
      const p = JSON.parse(init.body);
      db.rpcs.push(p);
      await new Promise((r) => setTimeout(r, Math.random() * delay));
      if (rpcStatus !== 200) return { ok: false, status: rpcStatus, json: async () => ({}) };
      let allowed = true;
      if (p.p_cap === null) { db.inT += p.p_in; db.outT += p.p_out; }
      else if (db.calls < p.p_cap) { db.calls++; db.inT += p.p_in; db.outT += p.p_out; }
      else allowed = false;
      return { ok: true, status: 200, json: async () => allowed };
    }
    if (url.includes('openai.com')) { db.provider++; return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'draft' }, finish_reason: 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 50 } }) }; }
    throw new Error('unexpected ' + url);
  };
  return db;
}
const go = (db, e = env, extra = {}) => handleAgent({ method: 'POST', ip: '10.0.0.' + Math.floor(Math.random() * 250), token: 'tok', body, ...extra }, e, db.fetch, { log: () => {} });

// backend selection
ok(serviceConfig(base) === null && usageStore(base, async () => ({})).kind === 'memory', 'no service key: memory backend');
ok(usageStore(env, async () => ({})).kind === 'supabase', 'service key: supabase backend');

// caps
ok(dailyCap({}, null) === 60 && dailyCap({ AGENT_USER_DAILY_CAP: '5' }, null) === 5, 'memory cap unchanged (60 or env)');
ok(dailyCap({}, 'free') === PLAN_DAILY_CALLS.free && dailyCap({}, 'pro') === PLAN_DAILY_CALLS.pro, 'plan allowances');
ok(dailyCap({ AGENT_USER_DAILY_CAP: '5' }, 'pro') === 5 && dailyCap({ AGENT_USER_DAILY_CAP: '500' }, 'go') === PLAN_DAILY_CALLS.go, 'env is a ceiling, never a raise');
ok(PLAN_DAILY_CALLS.free === 10 && PLAN_DAILY_CALLS.go === 12 && PLAN_DAILY_CALLS.plus === 30 && PLAN_DAILY_CALLS.pro === 60, 'starting values from the brief');

// happy path: reserve before, record after
resetAgentLimits();
let db = fakeDb();
let r = await go(db);
ok(r.status === 200 && db.provider === 1, 'allowed call reaches provider');
ok(db.rpcs[0].p_cap === PLAN_DAILY_CALLS.go && db.rpcs[0].p_in === 0 && db.rpcs[1].p_cap === null && db.rpcs[1].p_in === 100 && db.rpcs[1].p_out === 50, 'reserve first, then tokens');
ok(db.headers.every((h) => h.authorization === 'Bearer ' + SERVICE && h.apikey === SERVICE), 'service key used server-side only');
ok(!JSON.stringify(r).includes(SERVICE), 'service key never in a response');

// over the allowance: 429 daily_limit and the provider is never called
db = fakeDb({ plan: 'go' });
db.calls = PLAN_DAILY_CALLS.go;
r = await go(db);
ok(r.status === 429 && r.body.error === 'daily_limit' && db.provider === 0, 'over allowance: 429 and no provider call');

// plan from the server, not the client: a "pro" claim in the body changes nothing
db = fakeDb({ plan: 'free' });
await go(db, env, { body: { ...body, plan: ['pro'], tier: 'pro' } });
ok(db.rpcs[0].p_cap === PLAN_DAILY_CALLS.free, 'plan read from profiles');
db = fakeDb({ plan: null });
await go(db);
ok(db.rpcs[0].p_cap === PLAN_DAILY_CALLS.free, 'no profile row means free');
db = fakeDb({ plan: 'platinum' });
await go(db);
ok(db.rpcs[0].p_cap === PLAN_DAILY_CALLS.free, 'unknown plan value means free');

// per-user pause from the profile
db = fakeDb({ paused: true });
r = await go(db);
ok(r.status === 403 && r.body.error === 'user_paused' && db.provider === 0 && db.rpcs.length === 0, 'paused user refused before counting');

// fail closed when the counter is unreachable
db = fakeDb({ rpcStatus: 500 });
r = await go(db);
ok(r.status === 503 && r.body.error === 'limit_check_failed' && db.provider === 0, 'rpc failure: no provider call');
db = fakeDb({ profileStatus: 500 });
r = await go(db);
ok(r.status === 503 && r.body.error === 'limit_check_failed' && db.provider === 0, 'profile failure: no provider call');

// concurrency: 20 parallel calls at the boundary never exceed the cap
db = fakeDb({ plan: 'go', delay: 20 });
db.calls = PLAN_DAILY_CALLS.go - 3;
const results = await Promise.all(Array.from({ length: 20 }, () => go(db)));
ok(results.filter((x) => x.status === 200).length === 3 && db.provider === 3 && db.calls === PLAN_DAILY_CALLS.go, 'parallel calls stop exactly at the cap (supabase)');
ok(results.filter((x) => x.status === 429).length === 17, 'the rest get daily_limit');
// same in the memory backend
const mem = memoryUsage();
const got = await Promise.all(Array.from({ length: 20 }, () => mem.reserve('u', 7, Date.now())));
ok(got.filter((x) => x === 'allowed').length === 7, 'parallel calls stop exactly at the cap (memory)');
ok((await mem.reserve('u', 7, Date.now() + 86400000)) === 'allowed', 'memory counter resets the next UTC day');

// without the service-role key, behavior is unchanged (memory cap from AGENT_USER_DAILY_CAP)
resetAgentLimits();
db = fakeDb();
const memEnv = { ...base, AGENT_USER_DAILY_CAP: '2' };
for (let i = 0; i < 2; i++) r = await go(db, memEnv);
ok(r.status === 200 && db.rpcs.length === 0, 'memory mode never calls the database');
r = await go(db, memEnv);
ok(r.status === 429 && r.body.error === 'daily_limit', 'memory mode cap still enforced');

// supabase adapter by itself
const sb = supabaseUsage(env, fakeDb().fetch);
ok((await sb.profile('x')).plan === 'go', 'adapter reads plan');

// schema has the pieces, locked down
const sql = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
ok(/create table if not exists public\.usage_daily/.test(sql) && /security definer/.test(sql) && /grant execute on function public\.increment_usage\(uuid, bigint, bigint, integer\) to service_role/.test(sql), 'usage table and definer function');
ok(/revoke all on public\.usage_daily from anon, authenticated/.test(sql) && /revoke all on function public\.increment_usage[^;]*from public, anon, authenticated/.test(sql), 'users cannot touch usage directly');
ok(/grant update \(paused, updated_at\) on public\.profiles to authenticated/.test(sql) && /revoke insert, update, delete on public\.profiles from anon, authenticated/.test(sql), 'users can only flip their own pause switch, never their plan');

// margin report (prices are placeholders, so this warns instead of failing the build)
for (const p of ['go', 'plus', 'pro']) {
  const cost = PLAN_DAILY_CALLS[p] * 30 * WORST_CALL_USD;
  const need = cost / (1 - MARGIN_FLOOR);
  if (PLAN_FEE[p] < need) console.log(`  note: ${p} fee $${PLAN_FEE[p]} is below the 60% floor ($${need.toFixed(2)}) at ${PLAN_DAILY_CALLS[p]} calls/day x $${WORST_CALL_USD} (assumptions, see docs/cost-model.md)`);
}
console.log(`usage ok: ${n} checks`);
