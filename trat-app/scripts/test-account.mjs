// "Delete my account and data", against a mocked Supabase. Run: node scripts/test-account.mjs
import { readFileSync } from 'node:fs';
import { handleDeleteAccount, handleState } from '../server/account.ts';
let n = 0;
const fails = [];
const ok = (c, m) => { n++; if (!c) fails.push(m); };
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

const SERVICE = 'svc-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
const base = { SUPABASE_URL: 'https://db.example.test', SUPABASE_ANON_KEY: 'anon-public' };
const full = { ...base, SUPABASE_SERVICE_ROLE_KEY: SERVICE };
const USER = '11111111-2222-3333-4444-555555555555';

function mock({ adminOk = true, throwOn = '' } = {}) {
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, ...init });
    if (throwOn && url.includes(throwOn)) throw new Error('network');
    if (url.endsWith('/auth/v1/user')) {
      const good = init.headers.authorization === 'Bearer good-token';
      return { ok: good, status: good ? 200 : 401, json: async () => (good ? { id: USER } : {}) };
    }
    if (url.includes('/auth/v1/admin/users/')) return { ok: adminOk, status: adminOk ? 200 : 500, json: async () => ({}) };
    return { ok: true, status: 204, json: async () => ({}) };
  };
  return { f, calls };
}
const logs = [];
const log = (l) => logs.push(JSON.stringify(l));
const del = (env, token, body, m = mock()) => handleDeleteAccount({ method: 'DELETE', token, body }, env, m.f, log).then((o) => ({ o, m }));

// Off without the service-role key (or without sign-in configured).
for (const env of [{}, base]) {
  const { o, m } = await del(env, 'good-token', { confirm: 'DELETE' });
  ok(o.status === 503 && o.body.error === 'not_available', 'route is off without keys: ' + JSON.stringify(env));
  ok(m.calls.length === 0, 'no calls when off');
}
// Wrong method.
ok((await handleDeleteAccount({ method: 'GET', token: 'good-token', body: null }, full, mock().f, log)).status === 405, 'GET is refused');
// Sign-in required.
{
  const { o, m } = await del(full, 'bad-token', { confirm: 'DELETE' });
  ok(o.status === 401, 'bad token refused');
  ok(!m.calls.some((c) => c.url.includes('/admin/')), 'no admin call with a bad token');
  ok((await del(full, '', { confirm: 'DELETE' })).o.status === 401, 'missing token refused');
}
// Confirm required.
for (const body of [null, {}, { confirm: 'delete' }, { confirm: true }, 'DELETE']) {
  const { o, m } = await del(full, 'good-token', body);
  ok(o.status === 400 && o.body.error === 'confirm_required', 'confirm required for ' + JSON.stringify(body));
  ok(!m.calls.some((c) => c.method === 'DELETE'), 'nothing deleted without confirm');
}
// Happy path: saved state removed, then the auth user (cascade removes the rest).
{
  const { o, m } = await del(full, 'good-token', { confirm: 'DELETE' });
  ok(o.status === 200 && o.body.ok === true, 'delete succeeds');
  const dels = m.calls.filter((c) => c.method === 'DELETE');
  ok(dels.length === 2, 'two deletes');
  ok(dels[0].url === `${base.SUPABASE_URL}/rest/v1/app_state?user_id=eq.${USER}`, 'saved state deleted for this user only');
  ok(dels[1].url === `${base.SUPABASE_URL}/auth/v1/admin/users/${USER}`, 'admin delete for this user');
  ok(dels.every((c) => c.headers.authorization === 'Bearer ' + SERVICE), 'deletes use the service key');
  ok(JSON.stringify(o.body).indexOf(SERVICE) < 0 && JSON.stringify(o.body).indexOf(USER) < 0, 'response holds no key or id');
}
// Admin failure and network failure are reported, never as success.
ok((await del(full, 'good-token', { confirm: 'DELETE' }, mock({ adminOk: false }))).o.status === 502, 'admin failure reported');
ok((await del(full, 'good-token', { confirm: 'DELETE' }, mock({ throwOn: '/admin/' }))).o.status === 502, 'network failure reported');
// Logs hold no key, token or id.
const all = logs.join('\n');
ok(!all.includes(SERVICE) && !all.includes('good-token') && !all.includes(USER), 'logs hold no key, token or id');
// Every table that holds a person's data cascades on account deletion.
const schema = read('../supabase/schema.sql');
for (const t of ['app_state', 'profiles', 'usage_daily', 'connections', 'pending_actions', 'audit_log', 'user_photos']) {
  const m = schema.match(new RegExp(`create table if not exists public\\.${t}\\s*\\(([\\s\\S]*?)\\n\\);`));
  ok(m && /references auth\.users\s*\(id\)\s*on delete cascade/.test(m[1]), `${t} must cascade when the account is deleted`);
}
// Saved app data through the server: only ever the verified person's own row.
{
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, ...init });
    if (url.endsWith('/auth/v1/user')) { const good = init.headers.authorization === 'Bearer good-token'; return { ok: good, status: good ? 200 : 401, json: async () => (good ? { id: USER } : {}) }; }
    return { ok: true, status: 200, json: async () => [{ state: { name: 'Sam' } }] };
  };
  const st = (method, token, body, env = full, g = f) => handleState({ method, token, body }, env, g);
  ok((await st('GET', 'good-token', null, base)).status === 503, 'saved data: off without the service key');
  ok((await st('GET', 'bad-token', null)).status === 401 && (await st('POST', '', { state: {} })).status === 401, 'saved data: sign-in required');
  ok(!calls.some((c) => c.url.includes('/rest/')), 'saved data: nothing is read before the sign-in is checked');
  const got = await st('GET', 'good-token', null);
  ok(got.status === 200 && got.body.state.name === 'Sam' && calls.at(-1).url.endsWith(`app_state?select=state&user_id=eq.${USER}`), 'saved data: reads the own row');
  const put = await st('POST', 'good-token', { state: { a: 1 }, user_id: 'someone-else' });
  const row = JSON.parse(calls.at(-1).body);
  ok(put.status === 200 && row.user_id === USER && row.state.a === 1, "saved data: writes the own row, whatever id the browser sends");
  for (const bad of [null, {}, { state: 'x' }, { state: [] }, { state: { a: 'x'.repeat(1_600_000) } }]) ok((await st('POST', 'good-token', bad)).status === 400, 'saved data: refused body');
  ok((await st('GET', 'good-token', null, full, async (u, i) => (u.includes('/rest/') ? { ok: false, status: 500, json: async () => ({}) } : f(u, i)))).status === 502, 'saved data: a failed read is never shown as empty');
  ok(!JSON.stringify([got, put]).includes(SERVICE), 'saved data: no key in the answer');
}
// The server may use every table, old and new. Signed-in people get only what the lines above in the file give them.
ok(/grant select, insert, update, delete on all tables in schema public to service_role;/.test(schema) && /alter default privileges in schema public grant select, insert, update, delete on tables to service_role;/.test(schema), 'the server can use every table, also ones added later');
ok(!/on all tables in schema public to[^;]*(anon|authenticated)/.test(schema) && !/alter default privileges[^;]*to[^;]*(anon|authenticated)/.test(schema), 'nobody else gets every table');
// UI wiring.
const ui = read('../src/components/DeleteAccount.tsx');
ok(ui.includes("typed !== 'DELETE'") && ui.includes('Type DELETE to confirm'), 'UI asks to type DELETE');
ok(ui.includes('deleteAccount(') && ui.includes('signOut()') && ui.includes('reset()'), 'UI deletes on the server, signs out, clears the device');
ok(ui.includes('Nothing was deleted') || ui.includes('nothing was deleted'), 'UI says nothing was deleted on failure');
ok(read('../src/pages/Settings.tsx').includes('<DeleteAccount />'), 'Settings shows delete');
ok(read('../api/account.ts').includes('export async function DELETE'), 'api route exists');

if (fails.length) { console.error(fails.map((m) => '  x ' + m).join('\n')); process.exit(1); }
console.log(`account: ${n} checks passed`);
