// A practice copy of the whole site for the signed-in browser tests: the built pages, the real server code in api/, and
// stand-ins for Supabase and the AI. Nothing leaves this machine. Run by e2e/playwright.config.ts, or by hand:
//   VITE_SUPABASE_URL=http://localhost:4320 VITE_SUPABASE_ANON_KEY=practice npx vite build --outDir .practice && node e2e/server.mjs
// PRACTICE_USERS: "sam" owns six businesses with sample payments, "new" has just signed up, and so
// have "desktop", "tablet", "phone" and the two with a 2, one for each screen the tests run on at the same time. Any password signs them in.
import http from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeDb } from '../scripts/fakedb.mjs';
import { seed } from './sample.mjs';

const PORT = Number(process.env.PORT || 4320);
const HERE = `http://localhost:${PORT}`;
const DIST = fileURLToPath(new URL('../.practice/', import.meta.url));
Object.assign(process.env, {
  SUPABASE_URL: HERE, SUPABASE_ANON_KEY: 'practice', SUPABASE_SERVICE_ROLE_KEY: 'service', AI_PROVIDER: 'openai', OPENAI_API_KEY: 'practice', OPENAI_MODEL: 'practice',
  ADMIN_EMAILS: 'sam@example.com', CRON_SECRET: 'practice', CONNECTIONS_KEY: 'MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=',
});

const db = fakeDb(Date.now() - 1000);
const sent = []; // what reached the AI, for the tests to look at
const USERS = { sam: '00000000-0000-4000-8000-00000000000a', new: '00000000-0000-4000-8000-00000000000b', desktop: '00000000-0000-4000-8000-00000000000c', tablet: '00000000-0000-4000-8000-00000000000d', phone: '00000000-0000-4000-8000-00000000000e', tablet2: '00000000-0000-4000-8000-00000000000f', phone2: '00000000-0000-4000-8000-000000000010' };
const userOf = (t) => Object.entries(USERS).find(([k]) => t === 'token-' + k);
await seed(db, USERS);
const day = () => new Date().toISOString().slice(0, 10);
db.fns.increment_usage = ({ p_user, p_cap }) => {
  if (p_cap === null) return true;
  const rows = (db.t.usage_daily ??= []);
  let r = rows.find((x) => x.user_id === p_user && x.day === day());
  if (!r) rows.push((r = { user_id: p_user, day: day(), calls: 0 }));
  if (r.calls >= p_cap) return false;
  r.calls++;
  return true;
};
db.fns.desk_stats = ({ p_user }) => (db.t.client_payments ?? []).filter((p) => p.user_id === p_user).map((p) => ({ k: 'paid', i: (db.t.desk_clients ?? []).find((c) => c.id === p.client_id)?.instance_id ?? '', t: p.paid_at, n: p.amount_cents - p.fee_cents }));
db.fns.pool_counts = () => [{ state: 'GA', cat: 'roofing', n: 120 }];
db.fns.pick_prospects = ({ p_limit }) => (db.t.prospect_pool ?? []).slice(0, p_limit);

const real = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith(HERE)) return real(url, init);
  if (String(url).includes('api.openai.com')) {
    const b = JSON.parse(init.body);
    sent.push(b);
    const last = b.messages.at(-1).content;
    const words = typeof last === 'string' ? `I read ${last.length} characters.` : 'I looked at your picture.';
    return Response.json({ model: 'practice', choices: [{ message: { content: words }, finish_reason: 'stop' }], usage: { prompt_tokens: 900, completion_tokens: 40 } });
  }
  throw new Error('the practice site reaches nothing outside: ' + url);
};

const OWN = { app_state: ['GET', 'POST'], user_photos: ['GET', 'POST', 'DELETE'] };
async function rest(req, path, body) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const service = token === 'service';
  const me = userOf(token)?.[1];
  const name = path.split(/[?/]/)[0];
  if (name === 'rpc') return service ? [200, db.fns[path.slice(4)] ? await db.rpc(path.slice(4), body) : []] : [403, {}];
  if (!service) {
    // What the row-level security in supabase/schema.sql allows a browser.
    if (!me || !OWN[name]?.includes(req.method) || (name === 'user_photos' && process.env.NO_PHOTOS)) return [name === 'user_photos' && process.env.NO_PHOTOS ? 404 : 403, { code: '42501' }];
    if (req.method === 'POST' && body.user_id !== me) return [403, {}];
    if (req.method === 'POST' && name === 'user_photos' && (db.t.user_photos ?? []).filter((p) => p.user_id === me).length >= 4) return [400, {}];
    if (req.method !== 'POST') path += (path.includes('?') ? '&' : '?') + 'user_id=eq.' + me;
  }
  const prefer = req.headers.prefer || '';
  if (req.method === 'GET') return [200, await db.get(path), { 'content-range': `0-0/${await db.count(path)}` }];
  if (req.method === 'POST') { await db.post(path, body, prefer); return [201, null]; }
  if (req.method === 'PATCH') { const n = await db.take(path, body); return [200, prefer.includes('representation') ? Array(n).fill({}) : null]; }
  if (req.method === 'DELETE') { await db.del(path); return [204, null]; }
  return [405, {}];
}
function auth(req, path, body) {
  const u = userOf((req.headers.authorization || '').replace('Bearer ', ''));
  const person = (k) => ({ id: USERS[k], email: `${k}@example.com`, email_confirmed_at: '2026-12-01T00:00:00Z' });
  if (path.startsWith('user')) return u ? [200, person(u[0])] : [401, {}];
  if (path.startsWith('token')) {
    const k = String(body?.email ?? '').split('@')[0];
    return USERS[k] ? [200, { access_token: 'token-' + k, refresh_token: 'r', expires_in: 360000, user: person(k) }] : [400, { error_code: 'invalid_credentials' }];
  }
  if (path.startsWith('signup')) return [200, { id: 'x', identities: [{}] }];
  return [200, {}];
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png' };
http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  const url = new URL(req.url, HERE);
  const json = () => { try { return JSON.parse(raw.toString() || 'null'); } catch { return null; } };
  const out = (status, body, head = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...head }); res.end(body === null || body === undefined ? '' : JSON.stringify(body)); };
  try {
    if (url.pathname === '/practice/sent') return out(200, sent);
    if (url.pathname.startsWith('/rest/v1/')) return out(...(await rest(req, req.url.slice(9), json())));
    if (url.pathname.startsWith('/auth/v1/')) return out(...auth(req, url.pathname.slice(9), json()));
    if (url.pathname.startsWith('/api/')) {
      const act = /^\/api\/actions\/([^/]+)\/(\w+)$/.exec(url.pathname);
      const file = new URL(`../api/${act ? 'actions' : url.pathname.slice(5)}.ts`, import.meta.url);
      const fn = existsSync(file) ? (await import(file.href))[req.method] : null;
      if (!fn) return out(405, { error: 'method_not_allowed' });
      const target = act ? `${HERE}/api/actions?id=${act[1]}&op=${act[2]}` : HERE + req.url;
      const r = await fn(new Request(target, { method: req.method, headers: req.headers, ...(raw.length ? { body: raw } : {}) }));
      res.writeHead(r.status, Object.fromEntries(r.headers));
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    const f = join(DIST, url.pathname === '/' ? 'index.html' : url.pathname);
    if (!f.startsWith(DIST) || !existsSync(f)) return out(404, {});
    res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' });
    res.end(readFileSync(f));
  } catch (e) {
    console.error(e);
    out(500, { error: 'practice_server' });
  }
}).listen(PORT, () => console.log('practice site on ' + HERE));
