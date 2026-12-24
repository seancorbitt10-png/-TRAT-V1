// Secret scan. Fails the build if anything that looks like a real credential is in the source tree,
// if a server-only variable name is used by browser code, or if .env.example holds a value for a secret.
// Run: node scripts/test-secrets.mjs   (history scan: node scripts/test-secrets.mjs --history, needs git)
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const fails = [];
let checks = 0;
const ok = (c, m) => { checks++; if (!c) fails.push(m); };

// Credential shapes. Each one is specific enough that a match is very likely real.
export const PATTERNS = [
  ['OpenAI key', /\bsk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{32,}\b/],
  ['Anthropic key', /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ['Stripe live key', /\b(?:sk|rk)_live_[A-Za-z0-9]{16,}/],
  ['Stripe webhook secret', /\bwhsec_[A-Za-z0-9]{20,}/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{40,}/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Private key block', /-----BEGIN (?:RSA |EC |OPENSSH |DSA |)PRIVATE KEY-----/],
  ['JWT (Supabase keys are JWTs)', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ['Supabase secret key', /\bsb_secret_[A-Za-z0-9_-]{20,}/],
  ['MailerLite token', /\bmlsn\.[A-Za-z0-9]{40,}/],
];
// Obvious test fixtures used by the unit tests. Anything else that matches fails.
const FIXTURE = /abcdefghijklmnop|test|fake|example|xxxx|0000000000/i;
const findSecrets = (text) => {
  const hits = [];
  for (const [name, re] of PATTERNS) {
    const g = new RegExp(re.source, 'g');
    for (const m of text.matchAll(g)) if (!FIXTURE.test(m[0])) hits.push(`${name}: ${m[0].slice(0, 8)}…`);
  }
  return hits;
};

// self-test: the scanner must catch real-looking keys and ignore fixtures
ok(findSecrets('k=sk-proj-' + 'Q'.repeat(10) + 'w8Zr2'.repeat(8)).length === 1, 'scanner should catch an OpenAI-shaped key');
ok(findSecrets('AKIA' + 'Q7RT2MZ8LKP4XW9B').length === 1, 'scanner should catch an AWS-shaped key');
ok(findSecrets('eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.' + 'Zm9vYmFyYmF6cXV4').length === 1, 'scanner should catch a JWT');
ok(findSecrets("OPENAI_API_KEY: 'sk-test-12345678'").length === 0, 'scanner should ignore test fixtures');

// 1. working tree
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'test-results', 'playwright-report', '.vercel']);
const files = [];
const walk = (p) => {
  const st = statSync(p);
  if (st.isDirectory()) { for (const f of readdirSync(p)) if (!SKIP_DIRS.has(f)) walk(join(p, f)); }
  else if (st.size < 2_000_000 && !/\.(png|jpe?g|gif|webp|ico|woff2?)$/i.test(p)) files.push(p);
};
walk(root);
for (const f of files) {
  const rel = relative(root, f);
  const base = rel.split('/').pop();
  ok(!(base.startsWith('.env') && base !== '.env.example'), `${rel}: env file in the source tree`);
  for (const h of findSecrets(readFileSync(f, 'utf8'))) fails.push(`${rel}: looks like a ${h}`);
}

// 2. server-only names never appear in browser code (anything under src/ ships to the browser)
const SERVER_ONLY = ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'CONNECTIONS_KEY', 'GOOGLE_PLACES_API_KEY', 'MAILERLITE_API_KEY'];
for (const f of files.filter((p) => relative(root, p).startsWith('src/'))) {
  const t = readFileSync(f, 'utf8');
  for (const n of SERVER_ONLY) ok(!t.includes(n), `${relative(root, f)}: names server-only variable ${n} in browser code`);
}
// and the built bundle, when one exists
const built = join(root, 'dist/index.html');
if (existsSync(built)) {
  const t = readFileSync(built, 'utf8');
  for (const n of SERVER_ONLY) ok(!t.includes(n), `dist/index.html contains ${n}`);
  // The bundle legitimately holds the public Supabase anon key (a JWT), so only a service-role JWT or another credential fails here.
  const serviceRole = [...t.matchAll(/\beyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)].some((m) => { try { return /service_role/.test(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { return false; } });
  ok(!serviceRole, 'dist/index.html contains a service-role key');
  ok(findSecrets(t).filter((h) => !h.startsWith('JWT')).length === 0, 'dist/index.html contains a credential-shaped string');
}

// 3. .env.example holds names only for secrets
const ex = readFileSync(join(root, '.env.example'), 'utf8');
for (const line of ex.split('\n')) {
  const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
  if (m && /(_KEY|_TOKEN|SECRET|PASSWORD)$/.test(m[1])) ok(m[2].trim() === '', `.env.example gives a value for ${m[1]}`);
}

// 4. optional: every commit in history
if (process.argv.includes('--history')) {
  const log = execFileSync('git', ['log', '-p', '--all', '--no-color'], { cwd: root, maxBuffer: 512 * 1024 * 1024, encoding: 'utf8' });
  const hits = findSecrets(log.split('\n').filter((l) => l.startsWith('+')).join('\n'));
  ok(hits.length === 0, `git history has credential-shaped strings: ${hits.join(', ')}`);
  console.log('history scanned: ' + (hits.length ? hits.length + ' hit(s)' : 'clean'));
}

if (fails.length) { console.error(fails.map((m) => '  x ' + m).join('\n')); process.exit(1); }
console.log(`secrets ok: ${checks} checks, ${files.length} files scanned`);
