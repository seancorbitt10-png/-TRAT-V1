// Honesty guard (replaces the old break-even math test). Run: node scripts/test-honesty.mjs
// 1. Proves the blueprint validator rejects projection fields and income wording.
// 2. Greps the app's code, prompts, data, playbooks and docs for income or earnings claims.
// $TRAT never predicts what a user will earn. Negated lines ("no guarantees", "never promise") are allowed.
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
let checks = 0;
const fails = [];
const ok = (cond, msg) => { checks++; if (!cond) fails.push(msg); };

// ---- 1. validator rejects projections ----
const live = join(root, 'src/data/businesses');
const parked = join(root, 'parked-blueprints');
const runValidator = (mutate) => {
  const tmp = mkdtempSync(join(tmpdir(), 'trat-honesty-'));
  const L = join(tmp, 'live'), P = join(tmp, 'parked');
  cpSync(live, L, { recursive: true });
  cpSync(parked, P, { recursive: true });
  const f = join(L, readdirSync(L).filter((x) => x.endsWith('.json')).sort()[0]);
  const b = JSON.parse(readFileSync(f, 'utf8'));
  mutate(b);
  writeFileSync(f, JSON.stringify(b, null, 2));
  const r = spawnSync(process.execPath, [join(root, 'scripts/validate.mjs')], { env: { ...process.env, TRAT_LIVE_DIR: L, TRAT_PARKED_DIR: P }, encoding: 'utf8' });
  rmSync(tmp, { recursive: true, force: true });
  return r;
};
ok(runValidator(() => {}).status === 0, 'validator should pass an unchanged copy');
const BAD = {
  'unit field': (b) => { b.unit = { singular: 'client', plural: 'clients', pricePerUnit: { min: 500, max: 900 }, profitPerUnit: { min: 400, max: 800 } }; },
  'timeline field': (b) => { b.timeline = { firstRevenueMonths: { min: 1, max: 3 }, breakEvenMonths: { min: 2, max: 5 }, basis: 'x' }; },
  'nested firstRevenueMonths': (b) => { b.selling.firstRevenueMonths = 2; },
  'clientsInCase': (b) => { b.whatItTakes.clientsInCase = 13; },
  'revenueEstimate': (b) => { b.revenueEstimate = { min: 1000, max: 3000 }; },
  'revenue milestone timing': (b) => { b.milestones.find((m) => m.kind === 'revenue').typical = '1-3 months'; },
  'priced sentence': (b) => { b.whatYouSell += ' Priced about $500-1,200 a month per business.'; },
  'retainer figure': (b) => { b.howItMakesMoney.push('A retainer of $300-600 per client.'); },
  'you could earn': (b) => { b.risks.push('You could earn a full-time income from this.'); },
  'break-even wording': (b) => { b.steps[0].instructions.push('Most users break even in month two.'); },
  'income in FAQ': (b) => { b.steps.find((s) => s.faq)?.faq.push({ q: 'How much?', a: 'Expect profit of $400 per client.' }); },
};
for (const [name, mutate] of Object.entries(BAD)) {
  const r = runValidator(mutate);
  ok(r.status === 1, `validator should reject: ${name}`);
}

// ---- 2. repo-wide grep ----
// Each pattern is an income or earnings claim. A line is allowed when it plainly negates or forbids the claim.
const FORBIDDEN = [
  /passive income/i,
  /get rich/i,
  /\bguaranteed? (income|earnings|profit|returns?|results|clients)\b/i,
  /\byou('ll| will| could| can| should) (earn|make|bring in)\b/i,
  /\b(earn|make|making|earning)s? (about |up to |over )?\$\s?\d/i,
  /\$\s?[\d,]+(\s?-\s?\$?[\d,]+)?\s*(a|per|\/)\s*(client|business|store|listing|customer)\b.*\b(retainer|earn|income|profit|charge)/i,
  /\b(retainer|retainers) (of|at|run|runs) (about )?\$/i,
  /\bpriced (about|at|around) \$/i,
  /\bprofit (per|of \$)/i,
  /\bbreak[- ]even (in|after|within|month)/i,
  /\b(months?|weeks?) (to|until) (first )?(revenue|profit|income|break[- ]even)\b/i,
  /\bfirstRevenueMonths|breakEvenMonths|profitPerUnit|pricePerUnit|clientsInCase|hoursPerWeekInCase\b/,
  /\bclients needed (for|to)\b/i,
  /\bfull[- ]time income\b/i,
];
const NEGATED = /\b(no|not|never|nothing|none|can't|cannot|doesn't|don't|won't|isn't|without|removed?|forbid\w*|rejects?|banned|refuses?|must not|avoid)\b/i;
const flagged = (u) => FORBIDDEN.some((re) => re.test(u)) && !NEGATED.test(u);
for (const u of ['You could earn $2,000 a month.', 'Priced about $500 per client.', 'Most users break even in month two.', 'A retainer of $300 per business.', 'Passive income on autopilot.', 'clients needed for $2,000'])
  ok(flagged(u), `the grep should flag: ${u}`);
for (const u of ['Nothing here predicts what you will earn.', 'No guarantees.', 'An email platform costs about $15-50 a month.', 'Never promise income.'])
  ok(!flagged(u), `the grep should allow: ${u}`);
const SCAN = ['src', 'server', 'api', 'parked-blueprints', 'docs', 'supabase', 'e2e', 'README.md', 'DESIGN.md', 'DEPLOY.md', 'SECURITY.md', 'CHANGELOG.md', 'index.html'];
// The two scripts that define the rules, and the retired archive (see its README), are skipped.
const SKIP = new Set(['scripts/test-honesty.mjs', 'scripts/validate.mjs']);
const EXT = /\.(ts|tsx|js|mjs|json|md|sql|html|css|txt)$/;
const files = [];
const walk = (p) => {
  let st; try { st = statSync(p); } catch { return; }
  if (st.isDirectory()) { for (const f of readdirSync(p)) if (f !== 'node_modules' && f !== 'dist') walk(join(p, f)); }
  else if (EXT.test(p)) files.push(p);
};
for (const s of SCAN) walk(join(root, s));
let lines = 0;
for (const f of files) {
  const rel = relative(root, f);
  if (SKIP.has(rel)) continue;
  // JSON blueprints and playbooks are one long line each value; split strings so negation is judged per sentence.
  const text = readFileSync(f, 'utf8');
  const units = f.endsWith('.json') ? text.split(/"\s*[,\]}\n]|\.\s/) : text.split('\n');
  for (const u of units) {
    lines++;
    for (const re of FORBIDDEN) {
      if (re.test(u) && !NEGATED.test(u)) fails.push(`${rel}: income or earnings claim (${re.source.slice(0, 40)}): "${u.trim().slice(0, 120)}"`);
    }
  }
}
ok(files.length > 30, `expected to scan the app, found ${files.length} files`);
// The agent's system prompt must keep its no-predictions rule.
ok(/no predictions or promises about earnings/i.test(readFileSync(join(root, 'server/agent.ts'), 'utf8')), 'server/agent.ts system prompt lost its no-earnings-predictions rule');

if (fails.length) { console.error(fails.map((m) => '  x ' + m).join('\n')); console.error(`\n${fails.length} honesty problem(s)`); process.exit(1); }
console.log(`honesty ok: ${checks} checks, ${files.length} files (${lines} lines) free of income claims`);
