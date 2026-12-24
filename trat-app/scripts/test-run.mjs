// Tests the run engine and the chat helper, including a full pass through the real Newsletter blueprint.
// Run: node scripts/test-run.mjs   (needs Node 22.18+ so .ts files load directly)
import { readFileSync } from 'node:fs';
import { startRun, completeStep, undoLast, runView, agentStepDue, ensureWorkStart, mergeNotes, nextStep, PREVIEW_AGENT_SECONDS } from '../src/lib/run.ts';
import { helperReply, looksLikeSecret, SECRET_REPLY } from '../src/lib/helper.ts';

let bad = 0, n = 0;
const ok = (cond, msg) => { n++; if (!cond) { bad++; console.error('  x ' + msg); } };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);

const mk = (id, who, extra = {}) => ({ id, title: id, who, minutes: 10, automation: who === 'trat' ? 'api' : 'manual', instructions: ['do it'], doneWhen: 'done', ...extra });
const T0 = '2026-12-07T12:00:00.000Z';
const at = (s) => new Date(Date.parse(T0) + s * 1000).toISOString();

// --- engine, small synthetic business: agent, you(account), agent, you(approval)
const steps = [mk('a', 'trat'), mk('b', 'you', { gate: 'account', why: 'Only you can.' }), mk('c', 'trat'), mk('d', 'you', { gate: 'approval' })];
let { run, notes } = startRun('biz', 'Biz', steps, T0, 'gyms');
eq(run.done, [], 'new run has nothing done');
eq(run.workStartedAt, T0, 'agent starts at once when first step is its');
eq(notes, [], 'no handoff while agent is working');
eq(runView(steps, run, false).phase, 'working', 'phase working');
eq(runView(steps, run, true).phase, 'paused', 'kill switch pauses');
ok(!agentStepDue(steps, run, false, Date.parse(at(PREVIEW_AGENT_SECONDS - 1))), 'not due before the time');
ok(agentStepDue(steps, run, false, Date.parse(at(PREVIEW_AGENT_SECONDS)))?.id === 'a', 'due after the time');
ok(!agentStepDue(steps, run, true, Date.parse(at(999))), 'never due while paused');

let r = completeStep('biz', 'Biz', steps, run, 'b', at(5));
ok(!r.changed && r.run === run, 'cannot finish a step that is not current');
r = completeStep('biz', 'Biz', steps, run, 'a', at(5));
ok(r.changed, 'agent step completes');
run = r.run;
eq(run.done, ['a'], 'a done');
ok(!run.workStartedAt, 'no work clock while the user is up');
eq(r.notes.length, 1, 'one handoff note');
eq(r.notes[0].id, 'biz:b:handoff', 'note id stable');
ok(r.notes[0].title.startsWith('Your turn:') && r.notes[0].body.includes('Only you can.') && r.notes[0].body.includes('10 min'), 'handoff note says why and how long');
eq(runView(steps, run, false).phase, 'waiting', 'phase waiting on user');
ok(!agentStepDue(steps, run, false, Date.parse(at(999))), 'agent never runs while the user is up');
const dbl = completeStep('biz', 'Biz', steps, run, 'a', at(6));
ok(!dbl.changed && dbl.run === run, 'double click does nothing');

r = completeStep('biz', 'Biz', steps, run, 'b', at(10));
run = r.run;
eq(r.notes, [], 'no note when agent is next');
eq(run.workStartedAt, at(10), 'agent resumes straight away after the user step');
eq(runView(steps, run, false).phase, 'working', 'working again');
r = completeStep('biz', 'Biz', steps, run, 'c', at(14)); run = r.run;
eq(r.notes[0].id, 'biz:d:handoff', 'second handoff');
r = completeStep('biz', 'Biz', steps, run, 'd', at(20)); run = r.run;
eq(runView(steps, run, false).phase, 'complete', 'complete at the end');
eq(r.notes[0].kind, 'complete', 'completion note');
eq(runView(steps, run, false).yourMinutesLeft, 0, 'no minutes left');

// undo
const un = undoLast(steps, run, at(30));
eq(un.done, ['a', 'b', 'c'], 'undo removes the last step');
eq(runView(steps, un, false).phase, 'waiting', 'back on the user step');
ok(undoLast(steps, startRun('b', 'B', steps, T0).run, T0).done.length === 0, 'undo with nothing done is safe');
const un2 = undoLast(steps, { ...run, done: ['a', 'b', 'c'] }, at(40));
eq(un2.done, ['a', 'b'], 'undo drops c');
eq(un2.workStartedAt, at(40), 'undo onto an agent step restarts its clock');

// ensureWorkStart repairs old saved runs
const old = { at: T0, done: [] };
eq(ensureWorkStart(steps, old, at(1)).workStartedAt, at(1), 'repairs a missing work clock');
ok(ensureWorkStart(steps, { at: T0, done: ['a'] }, at(1)).workStartedAt === undefined, 'no clock added for user steps');

// notes merge
const n1 = { id: 'x', at: T0, bizId: 'b', kind: 'handoff', title: 't', body: '', read: true };
const merged = mergeNotes([n1], [{ ...n1, read: false }]);
eq(merged.length, 1, 'same id replaces');
ok(merged[0].read === false, 'replacement comes back unread');
eq(mergeNotes([n1], []).length, 1, 'empty merge is a no-op');
eq(mergeNotes([], Array.from({ length: 80 }, (_, i) => ({ ...n1, id: 'n' + i })), 60).length, 60, 'notes capped');

// --- the parked missed-call recovery blueprint keeps its handoffs, and every open business follows the shared order
const mcr = JSON.parse(readFileSync(new URL('../parked-blueprints/missed-call-recovery.json', import.meta.url), 'utf8'));
eq(mcr.steps.map((x) => `${x.who === 'you' ? 'YOU' : 'trat'}:${x.id}`).join(' '), 'trat:area trat:list YOU:reach trat:demo YOU:agreement trat:setup YOU:forward', 'missed-call recovery step order');
ok(mcr.steps.find((x) => x.id === 'reach').instructions.some((l) => /Do Not Call/.test(l)), 'outreach step reminds about Do Not Call');
{
  const { readdirSync } = await import('node:fs');
  const dir = new URL('../src/data/businesses/', import.meta.url);
  const open = readdirSync(dir).filter((f) => f.endsWith('.json'));
  eq(open.length, 6, 'six open businesses');
  for (const f of open) {
    const b = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    eq(b.steps.map((x) => `${x.who === 'you' ? 'YOU' : 'trat'}:${x.id}`).join(' '), 'YOU:area YOU:close YOU:price YOU:sender YOU:reach trat:list trat:replies YOU:payment trat:onboard trat:connect', `${b.id} step order`);
    for (const x of b.steps.filter((y) => y.who === 'you')) ok(x.gate && x.why && x.instructions.length >= 2, `${b.id} step ${x.id} has gate, why and directions`);
    ok(b.steps.find((x) => x.id === 'reach').faq.some((q) => /unsubscribe/i.test(q.a)), `${b.id} outreach step mentions unsubscribe`);
  }
}

// --- the parked Newsletter blueprint, start to finish (a fixture for the run engine and helper)
const biz = JSON.parse(readFileSync(new URL('../parked-blueprints/newsletter-management.json', import.meta.url), 'utf8'));
const s = biz.steps;
const order = s.map((x) => `${x.who === 'you' ? 'YOU' : 'trat'}:${x.id}`).join(' ');
eq(order, 'trat:research trat:sample YOU:account YOU:billing YOU:domain YOU:connect YOU:pitch YOU:list YOU:send', 'newsletter step order');
for (const x of s.filter((y) => y.who === 'you')) {
  ok(x.gate && x.why && x.instructions.length >= 2, `newsletter step ${x.id} has gate, why and directions`);
}
let t = 0;
let st = startRun(biz.id, biz.name, s, at(t));
let run2 = st.run;
const seen = [];
let guard = 0;
while (guard++ < 50) {
  const v = runView(s, run2, false);
  if (v.phase === 'complete') break;
  if (v.phase === 'working') {
    t += PREVIEW_AGENT_SECONDS;
    const due = agentStepDue(s, run2, false, Date.parse(at(t)));
    ok(due && due.id === v.step.id, `agent step ${v.step.id} comes due`);
    run2 = completeStep(biz.id, biz.name, s, run2, due.id, at(t)).run;
  } else {
    seen.push(v.step.id);
    t += 60;
    run2 = completeStep(biz.id, biz.name, s, run2, v.step.id, at(t)).run;
  }
}
eq(seen, ['account', 'billing', 'domain', 'connect', 'pitch', 'list', 'send'], 'user is asked in the right order');
eq(runView(s, run2, false).phase, 'complete', 'newsletter run completes');
eq(run2.done.length, s.length, 'every step finished once');

// --- helper
const accountStep = s.find((x) => x.id === 'account');
const billingStep = s.find((x) => x.id === 'billing');
const waiting = (step) => ({ bizName: biz.name, step, phase: 'waiting' });
ok(looksLikeSecret('here is my token ' + 'a'.repeat(40)), 'long token detected');
ok(looksLikeSecret('my card is 4242 4242 4242 4242'), 'card number detected');
ok(looksLikeSecret('ssn 123-45-6789'), 'ssn detected');
ok(!looksLikeSecret('How do I verify my email address?'), 'normal question is not a secret');
eq(helperReply('should I send you my password?', waiting(accountStep)), SECRET_REPLY, 'refuses to take a password');
eq(helperReply('token: ' + 'x9'.repeat(20), waiting(accountStep)), SECRET_REPLY, 'refuses pasted token');
ok(helperReply('I never got the verification email', waiting(accountStep)).includes('spam'), 'FAQ: verification email');
ok(helperReply('why do you need me to do this? can you do it for me', waiting(accountStep)).includes('Only you can create'), 'why answer');
ok(helperReply('can you create the account for me?', waiting(accountStep)).startsWith('No.'), 'FAQ: create account for me');
ok(helperReply('how much does it cost', waiting(billingStep)).includes('$12'), 'billing cost answer');
ok(helperReply('why cant I use the free plan', waiting(billingStep)).includes('250 subscribers'), 'free plan answer');
ok(helperReply('how long will this take', waiting(accountStep)).includes('15 minutes'), 'time answer');
ok(helperReply('how long does confirmation take?', waiting(accountStep)).includes('does not publish'), 'specific "how long" still matches its FAQ');
ok(helperReply("I'm stuck", waiting(accountStep)).includes('Open MailerLite'), 'stuck repeats first direction');
ok(helperReply('I finished it', waiting(accountStep)).includes('I did it'), 'done answer points at the button');
ok(helperReply('what is the airspeed of a swallow', waiting(accountStep)).includes("can't answer that"), 'honest fallback');
ok(helperReply('anything', { bizName: 'x', step: accountStep, phase: 'working' }).includes('working on'), 'working phase answer');
ok(helperReply('anything', { bizName: 'x', step: accountStep, phase: 'paused' }).includes('kill switch'), 'paused phase answer');
ok(helperReply('anything', { phase: 'complete' }).includes('done'), 'complete answer');
ok(helperReply('hello', {}).length > 0, 'greeting with no step');
ok(helperReply('', waiting(accountStep)).length > 0, 'empty message handled');

if (bad) { console.error(`${bad} of ${n} checks failed`); process.exit(1); }
console.log(`run engine and helper ok: ${n} checks`);
