// Checks every blueprint before build: required fields, plan counts, step integrity, https-only links, honest wording.
import { readdirSync, readFileSync } from 'node:fs';
// Live blueprints are what the app loads. Parked ones are kept complete and valid so bringing one back is safe.
const liveDir = new URL('../src/data/businesses/', import.meta.url);
const parkedDir = new URL('../parked-blueprints/', import.meta.url);
const jsons = (d) => readdirSync(d).filter((f) => f.endsWith('.json'));
const entries = [...jsons(liveDir).map((f) => ({ dir: liveDir, f, live: true })), ...jsons(parkedDir).map((f) => ({ dir: parkedDir, f, live: false }))];
const files = entries;
const errs = [];
const err = (id, m) => errs.push(`${id}: ${m}`);
const PLANS = ['free', 'go', 'plus', 'pro'];
// The whole catalog (live + parked) must stay 1/3/2/3, so parking a business can never lose one.
// Plus has 2 for now: no third business passed the screening. Add one, then raise this to 3.
const want = { free: 1, go: 3, plus: 2, pro: 3 };
let liveCount = 0;
const count = { free: 0, go: 0, plus: 0, pro: 0 };
const ids = new Set();
const BANNED = [/guarantee[sd]?\b(?! of)/i, /passive income/i, /get rich/i, /risk[- ]free/i, /\bearn \$\d+[,\d]*\s*(a|per) (day|week)/i];
const ALLOWED_NEG = /(no guarantee|not guarantee|never promise|do not promise|doesn't guarantee|cannot guarantee|not a guarantee|guaranteed (jobs|rankings)|guarantees more jobs|promise rankings|promise recovered|promise more booked|promise more)/i;
const urlOK = (u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };
const textOf = (o) => JSON.stringify(o);

for (const { dir, f, live } of files) {
  if (live) liveCount++;
  const b = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
  const id = b.id ?? f;
  if (id + '.json' !== f) err(id, 'id must match file name');
  if (ids.has(id)) err(id, 'duplicate id'); ids.add(id);
  if (!PLANS.includes(b.plan)) err(id, 'bad plan'); else count[b.plan]++;
  for (const k of ['name','tagline','icon','category','whatYouSell','whatCustomerGets','howItMakesMoney','risks','steps','unit','timeline','ongoing','selling','apis','approvals','compliance','evidence','evidenceStrength','milestones','slotRule','userHoursPerWeek','setupCost','monthlyRunCost','whatItTakes'])
    if (b[k] === undefined || b[k] === null) err(id, `missing ${k}`);
  if (b.placeholder) err(id, 'placeholder blueprints are not allowed in the catalog');
  if (b.risks?.length < 3) err(id, 'needs at least 3 honest risks');
  if (!b.evidence?.length) err(id, 'needs evidence');
  for (const e of b.evidence ?? []) if (!urlOK(e.url)) err(id, `evidence link not https: ${e.url}`);
  const sids = new Set();
  for (const s of b.steps ?? []) {
    if (sids.has(s.id)) err(id, `duplicate step ${s.id}`); sids.add(s.id);
    if (!s.instructions?.length || !s.doneWhen) err(id, `step ${s.id} missing instructions or doneWhen`);
    if (s.link && !urlOK(s.link.url)) err(id, `step link not https: ${s.link.url}`);
    if (s.who === 'trat' && s.automation === 'manual') err(id, `step ${s.id} is by $TRAT but marked manual`);
  }
  // handoff rules: every step the user must do for an account, payment or approval says why, gives short directions, and points somewhere
  const GATES = ['account', 'billing', 'approval', 'info'];
  for (const s of b.steps ?? []) {
    if (s.gate !== undefined) {
      if (!GATES.includes(s.gate)) err(id, `step ${s.id} has unknown gate ${s.gate}`);
      if (s.who !== 'you') err(id, `step ${s.id} has a gate but is not a "you" step`);
      if (!s.why || s.why.length < 20) err(id, `step ${s.id} needs a "why" sentence`);
      if (s.instructions.length < 2 || s.instructions.length > 7) err(id, `step ${s.id} should have 2-7 direction lines`);
      for (const line of s.instructions) if (line.length > 140) err(id, `step ${s.id} has a direction over 140 characters: "${line.slice(0, 40)}..."`);
      if ((s.gate === 'account' || s.gate === 'billing') && !s.link) err(id, `step ${s.id} (${s.gate}) needs a link to where the user goes`);
      if (s.minutes > 30 && s.gate !== 'approval') err(id, `step ${s.id} is over 30 minutes; split it`);
    }
    for (const f of s.faq ?? []) {
      if (!f.q?.trim() || !f.a?.trim()) err(id, `step ${s.id} has an empty FAQ entry`);
      if (BANNED.some((re) => re.test(f.a)) && !ALLOWED_NEG.test(f.a)) err(id, `step ${s.id} FAQ has risky wording`);
    }
    // nothing in the blueprint may ask people to type a secret into $TRAT's chat or a form here
    if (/\b(paste|type|enter|send)\b[^.]{0,50}\b(password|card number|cvv)\b[^.]{0,40}\b(here|chat|\$TRAT)\b/i.test(JSON.stringify(s.instructions))) err(id, `step ${s.id} asks for a secret in $TRAT`);
  }
  if (b.startQuestion && (!b.startQuestion.label || !b.startQuestion.placeholder)) err(id, 'startQuestion needs label and placeholder');
  // a business that ends in user steps must stop on the user at least once before the agent's last step finishes it
  const firstYou = (b.steps ?? []).findIndex((s) => s.who === 'you');
  if ((b.steps ?? []).some((s) => s.gate) && firstYou < 0) err(id, 'has gates but no user step');
  for (const m of b.milestones ?? []) if (m.afterStep && !sids.has(m.afterStep)) err(id, `milestone ${m.id} points at missing step`);
  if (!b.milestones?.some((m) => m.kind === 'revenue')) err(id, 'needs a revenue milestone');
  for (const a of b.apis ?? []) if (!urlOK(a.url)) err(id, `api link not https: ${a.url}`);
  for (const c of b.compliance ?? []) if (c.url && !urlOK(c.url)) err(id, `compliance link not https: ${c.url}`);
  // numbers
  const r = (x, n) => { if (!x || x.min > x.max || x.min < 0) err(id, `bad range ${n}`); };
  r(b.setupCost, 'setupCost'); r(b.monthlyRunCost, 'monthlyRunCost'); r(b.userHoursPerWeek, 'userHoursPerWeek');
  if (b.timeline) { r(b.timeline.firstRevenueMonths, 'firstRevenueMonths'); r(b.timeline.breakEvenMonths, 'breakEvenMonths'); }
  if (b.unit) { r(b.unit.profitPerUnit, 'profitPerUnit'); if (b.unit.profitPerUnit.min <= 0) err(id, 'profitPerUnit.min must be above 0'); }
  if (b.unit) { r(b.unit.pricePerUnit, 'pricePerUnit'); if (b.unit.profitPerUnit.max > b.unit.pricePerUnit.max || b.unit.profitPerUnit.min > b.unit.pricePerUnit.min) err(id, 'profit per unit cannot exceed price per unit'); }
  if (b.revenueEstimate) err(id, 'revenueEstimate was removed; use whatItTakes');
  if (!b.whatItTakes?.needs?.length || !b.whatItTakes?.hoursPerWeekInCase || !b.whatItTakes?.clientsInCase) err(id, 'whatItTakes needs clientsInCase, hoursPerWeekInCase and needs');
  const stepMin = (b.steps ?? []).reduce((n, s) => n + s.minutes, 0);
  if (b.setupHours && Math.abs(stepMin / 60 - b.setupHours) > b.setupHours * 0.8 + 2) err(id, `setupHours ${b.setupHours} far from step total ${(stepMin / 60).toFixed(1)}h`);
  if (b.evidenceStrength === 'data' && !(b.evidence ?? []).some((e) => e.kind === 'data')) err(id, 'evidenceStrength=data needs data evidence');
  // claims
  const t = textOf({ w: b.whatYouSell, h: b.howItMakesMoney, t: b.tagline, c: b.whatCustomerGets });
  for (const re of BANNED) if (re.test(t) && !ALLOWED_NEG.test(t)) err(id, `risky wording matched ${re}`);
  // sales requiring selling should say so
  if (['outreach'].includes(b.selling?.channel) && !b.steps.some((s) => /pitch|reach|talk/i.test(s.id))) err(id, 'outreach business has no selling step');
  // approvals must exist for anything posting publicly
  if (!b.approvals?.length) err(id, 'needs at least one human approval');
}
for (const p of PLANS) if (count[p] !== want[p]) errs.push(`catalog: expected ${want[p]} ${p} businesses (live + parked), found ${count[p]}`);
// Live blueprints must not promise earnings: no price-per-client or income figures in customer-facing text.
const EARN = /\$\s?[\d,]+(?:\s?-\s?\$?[\d,]+)?\s*(?:a|per|\/)\s*(?:month|mo|client)\b|\bpriced? (?:about|at)\b|\bprofit\b/i;
for (const { dir, f, live } of files) {
  if (!live) continue;
  const b = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
  for (const [k, v] of [['tagline', b.tagline], ['whatYouSell', b.whatYouSell], ['whatCustomerGets', b.whatCustomerGets], ...b.howItMakesMoney.map((t, i) => ['howItMakesMoney.' + i, t])])
    if (typeof v === 'string' && EARN.test(v) && !/platform|plan|tool/i.test(v)) errs.push(`${b.id}: ${k} states an income or price figure`);
}
if (liveCount < 1) errs.push('catalog: at least one blueprint must be live');
if (errs.length) { console.error(errs.map((e) => '  x ' + e).join('\n')); console.error(`\n${errs.length} problem(s) in ${files.length} blueprints`); process.exit(1); }
console.log(`ok: ${files.length} blueprints (${liveCount} live, ${files.length - liveCount} parked), plans ${JSON.stringify(count)}`);
