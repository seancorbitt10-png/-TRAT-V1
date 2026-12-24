// Up to 3 business instances per person: ids, names, migration of old saves, the cap and clamping. Run: node scripts/test-instances.mjs
import { MAX_BUSINESSES, STATE_VERSION, addInstance, canStart, clampInstances, migrateStarted, pickInstance } from '../src/lib/instances.ts';
import { readFileSync } from 'node:fs';
let n = 0;
const fails = [];
const ok = (c, m) => { n++; if (!c) fails.push(m); };
const names = { 'newsletter-management': 'Newsletter management', 'gbp-management': 'Google Business Profile management' };
const nameOf = (id) => names[id];
let r = 0;
const rand = () => 'r' + ++r;

ok(MAX_BUSINESSES === 25 && STATE_VERSION === 2, 'cap is 25 (each copy is paid for separately), state version 2');

// version 1 saves (keyed by business id) migrate in place, keeping the key as the instance id
const v1 = { 'newsletter-management': { at: '2026-12-01T00:00:00Z', niche: 'dentists' }, 'parked-thing': { at: '2026-12-02T00:00:00Z' }, 'BAD KEY': { at: 'x' }, 'gbp-management': 'not an object' };
const m = migrateStarted(v1, nameOf);
ok(Object.keys(m).length === 1, 'unknown blueprints and junk entries are dropped');
ok(m['newsletter-management'].bizId === 'newsletter-management' && m['newsletter-management'].name === 'Newsletter management' && m['newsletter-management'].niche === 'dentists', 'v1 entry becomes an instance with the same id');
ok(JSON.stringify(migrateStarted(m, nameOf)) === JSON.stringify(m), 'migration is idempotent');
ok(Object.keys(migrateStarted(null, nameOf)).length === 0 && Object.keys(migrateStarted([1, 2], nameOf)).length === 0, 'bad input gives no instances');

// duplicates allowed, each with its own id and a numbered name
let s = {};
let a = addInstance(s, 'newsletter-management', 'Newsletter management', '2026-12-16T01:00:00Z', 'dentists', rand); s = a.started;
ok(a.id === 'newsletter-management' && s[a.id].name === 'Newsletter management', 'first copy keeps the plain id and name');
let b = addInstance(s, 'newsletter-management', 'Newsletter management', '2026-12-16T02:00:00Z', 'gyms', rand); s = b.started;
ok(b.id !== a.id && b.id.startsWith('newsletter-management-') && s[b.id].name === 'Newsletter management 2', 'second copy gets its own id and "2"');
ok(s[b.id].niche === 'gyms' && s[a.id].niche === 'dentists', 'each copy keeps its own niche');
let c = addInstance(s, 'newsletter-management', 'Newsletter management', '2026-12-16T03:00:00Z', undefined, rand); s = c.started;
ok(s[c.id].name === 'Newsletter management 3' && Object.keys(s).length === 3, 'third copy');
ok(canStart(s) && !canStart(s, 3), 'the cap is a parameter: 3 copies fill a cap of 3');
{
  let full = s;
  for (let i = 0; i < 22; i++) full = addInstance(full, 'gbp-management', 'Google Business Profile management', 'now', undefined, rand).started;
  ok(Object.keys(full).length === 25 && !canStart(full) && 'error' in addInstance(full, 'gbp-management', 'Google Business Profile management', 'now', undefined, rand), 'a 26th start is refused');
}
// removing copy 2 frees "2" for the next one
const { [b.id]: _gone, ...rest } = s;
const d = addInstance(rest, 'newsletter-management', 'Newsletter management', '2026-12-16T04:00:00Z', undefined, rand);
ok(!('error' in d) && d.started[d.id].name === 'Newsletter management 2', 'a freed number is reused');
// id collisions are retried
let k = 0;
const e1 = addInstance({ 'newsletter-management': s[a.id], 'newsletter-management-x': s[a.id] }, 'newsletter-management', 'Newsletter management', 'now', undefined, () => (k++ === 0 ? 'x' : 'y'));
ok(!('error' in e1) && e1.id === 'newsletter-management-y', 'colliding random id is retried');

// clamp keeps the oldest three
const many = {};
for (let i = 0; i < 27; i++) many['newsletter-management-' + i] = { at: new Date(Date.UTC(2026, 11, 28 - i)).toISOString(), bizId: 'newsletter-management', name: 'N' + i };
const cl = clampInstances(many);
ok(Object.keys(cl.started).length === 25 && cl.dropped.length === 2, 'clamp keeps 25');
ok(cl.dropped.includes('newsletter-management-0') && cl.dropped.includes('newsletter-management-1'), 'clamp drops the newest');

// which copy the chat bar talks to
ok(pickInstance(s, b.id) === b.id, 'named instance wins');
ok(pickInstance(s, 'nope') === c.id, 'otherwise the most recently started');
ok(pickInstance({}) === undefined, 'none when nothing runs');

// the app and server share the constant; the database enforces it too
const store = readFileSync(new URL('../src/lib/store.tsx', import.meta.url), 'utf8');
ok(store.includes('normalizeStarted') && store.includes('addInstance'), 'store uses the shared instance helpers');
ok(readFileSync(new URL('../src/components/Sync.tsx', import.meta.url), 'utf8').includes('normalizeStarted(r.started)'), 'sync clamps and migrates loaded data');
const schema = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
ok(/app_state_max_businesses/.test(schema) && /> 25/.test(schema), 'database rejects more than 25 businesses');
ok(!/one user per niche/i.test(readFileSync(new URL('../src/lib/instances.ts', import.meta.url), 'utf8')), 'slot rule is not implemented (Part 5 decision)');

// the screens use instances: a page per running copy, the cap shown and enforced on the start button
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
ok(src('App.tsx').includes('path="run/:instanceId"'), 'each running copy has its own page');
const detail = src('pages/BusinessDetail.tsx');
ok(detail.includes('canStart(state.started)') && detail.includes('disabled={!ready || !room || !!lawyer}'), 'start button is disabled at the cap');
ok(detail.includes('Remove one to start another.') && detail.includes('You have {inUse}.'), 'the cap is explained and the count shown');
ok(/nav\(`\/run\/\$\{inst\.id\}`\)/.test(detail) && detail.includes('kickoff(inst.id'), 'starting opens the new copy and its agent works on that copy');
ok(src('pages/Run.tsx').includes('Yes, remove'), 'removing a copy asks for confirmation');
ok(src('components/BottomChat.tsx').includes("matchPath('/run/:id'"), 'chat bar follows the copy on screen');
ok(src('lib/useAgent.ts').includes('instance: inst ?'), 'agent gets the copy name and niche');

if (fails.length) { console.error(fails.map((x) => '  x ' + x).join('\n')); process.exit(1); }
console.log(`instances ok: ${n} checks`);
