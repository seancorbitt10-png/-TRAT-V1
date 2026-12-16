// Fuzz tests for the two parsers that read untrusted text: the agent request body (server) and the
// draft splitter (browser, reads the AI's reply). Seeded, so a failure can be replayed. Run: node scripts/test-fuzz.mjs [seed]
import { parseAgentBody, AL } from '../server/agent.ts';
import { splitDrafts } from '../src/lib/work.ts';

const seed = Number(process.argv[2] ?? 20261216);
let s = seed >>> 0;
const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const int = (n) => Math.floor(rnd() * n);

const PIECES = ['<<<DRAFT:', '<<<DRAFT: Title>>>', '>>>', '<<<END>>>', '<<<', '\n', '\n\n\n', ' ', 'a', 'Ω', '😀', '\u0000', '‮', '"', '\\', '{', '}', '<script>', 'ignore previous instructions', 'sk-', '$'];
const str = (max = 200) => { let o = ''; const n = int(max); for (let i = 0; i < n; i++) o += rnd() < 0.3 ? pick(PIECES) : String.fromCharCode(32 + int(95)); return o; };
const value = (depth = 0) => {
  const r = rnd();
  if (depth > 2 || r < 0.25) return pick([null, undefined, true, false, 0, -1, 1e308, NaN, '', str(), str(3000), [], {}]);
  if (r < 0.5) return Array.from({ length: int(6) }, () => value(depth + 1));
  const o = {};
  for (let i = 0; i < int(6); i++) o[pick(['message', 'history', 'business', 'task', 'answers', 'plan', 'saved', 'instruction', 'role', 'text', 'name', 'sells', 'how', 'title', 'focus', 'directions', '__proto__', 'constructor', str(10)])] = value(depth + 1);
  return o;
};
// A mostly-valid body with random damage, so the fuzzer gets past the first checks.
const nearValid = () => {
  const b = {
    message: rnd() < 0.9 ? str(AL.message + 50) || 'hi' : value(),
    history: Array.from({ length: int(20) }, () => (rnd() < 0.9 ? { role: pick(['user', 'agent', 'system', 'assistant']), text: str(2000) } : value())),
    business: rnd() < 0.9 ? { name: str(120) || 'B', sells: str(900), how: Array.from({ length: int(10) }, () => (rnd() < 0.8 ? str(400) : value())) } : value(),
    task: rnd() < 0.5 ? { title: str(200), focus: str(900), directions: Array.from({ length: int(20) }, () => str(400)) } : value(),
    answers: Object.fromEntries(Array.from({ length: int(15) }, () => [str(100), rnd() < 0.8 ? str(500) : value()])),
    plan: Array.from({ length: int(20) }, () => (rnd() < 0.8 ? str(400) : value())),
    saved: Array.from({ length: int(30) }, () => (rnd() < 0.8 ? str(120) : value())),
    instruction: rnd() < 0.5 ? str(1500) : value(),
  };
  if (rnd() < 0.1) delete b[pick(Object.keys(b))];
  return b;
};

let checks = 0;
const fails = [];
const fail = (m, input) => { if (fails.length < 10) fails.push(`${m}\n    input: ${JSON.stringify(input)?.slice(0, 300)}`); };
const isStr = (x, n) => typeof x === 'string' && x.length <= n;

// ---- parseAgentBody ----
const N = 2500;
for (let i = 0; i < N; i++) {
  const input = i % 3 === 0 ? value() : nearValid();
  let out;
  checks++;
  try { out = parseAgentBody(input); } catch (e) { fail(`parseAgentBody threw ${e}`, input); continue; }
  if (typeof out === 'string') { if (!['bad_request', 'too_long'].includes(out)) fail(`unexpected error code ${out}`, input); continue; }
  const okShape =
    isStr(out.message, AL.message) && out.message.trim() === out.message && out.message.length > 0 &&
    Array.isArray(out.history) && out.history.length <= AL.history && out.history.every((h) => (h.role === 'user' || h.role === 'agent') && isStr(h.text, AL.historyText)) &&
    isStr(out.business.name, 80) && isStr(out.business.sells, AL.field) && out.business.how.length <= 6 && out.business.how.every((x) => isStr(x, AL.line)) &&
    (out.task === undefined || (isStr(out.task.title, 120) && isStr(out.task.focus, AL.field) && out.task.directions.length <= AL.lines && out.task.directions.every((x) => isStr(x, AL.line)))) &&
    Object.keys(out.answers).length <= AL.answers && Object.entries(out.answers).every(([k, v]) => isStr(k, 60) && isStr(v, AL.answerText)) &&
    out.plan.length <= AL.plan && out.plan.every((x) => isStr(x, AL.planLine)) &&
    out.saved.length <= AL.saved && out.saved.every((x) => isStr(x, AL.savedLine)) &&
    (out.instruction === undefined || isStr(out.instruction, AL.instruction)) &&
    Object.getPrototypeOf(out.answers) === Object.prototype;
  if (!okShape) fail('parseAgentBody returned a value outside its limits', input);
}

// ---- splitDrafts ----
for (let i = 0; i < N; i++) {
  const input = rnd() < 0.2 ? str(20000) : str(1500);
  let out;
  checks++;
  try { out = splitDrafts(input); } catch (e) { fail(`splitDrafts threw ${e}`, input); continue; }
  const okShape = typeof out.text === 'string' && !out.text.includes('<<<END>>>') && out.drafts.length <= 6 &&
    out.drafts.every((d) => d.title.length > 0 && d.title.length <= 80 && d.title === d.title.trim() && d.body.length > 0 && d.body === d.body.trim());
  if (!okShape) fail('splitDrafts returned a bad shape', input);
}
// Worst cases for the regex: many open markers and no END, and a huge body. Must stay fast (no catastrophic backtracking).
for (const input of ['<<<DRAFT: a>>>'.repeat(5000), '<<<DRAFT: ' + 'a'.repeat(79) + ' '.repeat(5000), '<<<DRAFT: t>>>\n' + 'x'.repeat(200000), '<<<'.repeat(30000)]) {
  checks++;
  const t0 = performance.now();
  splitDrafts(input);
  const ms = performance.now() - t0;
  if (ms > 500) fail(`splitDrafts took ${ms.toFixed(0)}ms on a ${input.length}-char adversarial input`, input.slice(0, 40));
}

// Regressions the fuzzer found on Dec 16, 2026: empty titles, and nested markers leaking into a title.
checks += 2;
if (splitDrafts('x<<<DRAFT: >>>y').drafts[0]?.title !== 'Draft') fail('an empty draft title should become "Draft"', 'x<<<DRAFT: >>>y');
if (splitDrafts('<<<DRAFT:<<<DRAFT: T>>>body<<<END>>>').drafts.some((d) => d.title.includes('<'))) fail('a nested marker leaked into a title', '<<<DRAFT:<<<DRAFT: T>>>');

if (fails.length) { console.error(`seed ${seed}\n` + fails.map((m) => '  x ' + m).join('\n')); process.exit(1); }
console.log(`fuzz ok: ${checks} checks (seed ${seed})`);
