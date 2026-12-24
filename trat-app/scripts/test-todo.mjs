// What the home screen says needs the person, and the company list file reader.
import { todos } from '../src/lib/todo.ts';
import { csvCells, parsePoolCsv } from '../src/lib/poolfile.ts';
let n = 0;
const ok = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } n++; };
const started = { a: { at: '2026-12-01T00:00:00Z', bizId: 'commercial-roofing', name: 'Roofing' }, b: { at: '2026-12-02T00:00:00Z', bizId: 'commercial-cleaning', name: 'Cleaning' } };
const copy = (o) => ({ instanceId: 'a', missing: [], autopilot: true, held: false, ...o });
const desk = (o) => ({ clients: [], replies: [], copies: [copy({}), copy({ instanceId: 'b' })], cold: { on: true, may: true }, ...o });
ok(todos(started, {}, desk({})).length === 0, 'everything set up and nothing waiting: nothing to do');
ok(todos(started, {}, null).length === 0, 'nothing is claimed before the server has answered');
let t = todos(started, {}, desk({ copies: [copy({ missing: [{ key: 'price', label: 'Set your monthly price' }], autopilot: false })] }));
ok(t[0].title === 'Finish setting up Roofing' && /1 step left/.test(t[0].about) && t[1].title === 'Set up Cleaning', 'unfinished and untouched setups');
t = todos(started, {}, desk({ copies: [copy({ autopilot: false }), copy({ instanceId: 'b', held: true, autopilot: false })] }));
ok(t.length === 1 && /ready to start finding clients/.test(t[0].title), 'a finished setup asks to be turned on, a held one does not');
ok(todos(started, {}, desk({ cold: { on: false, reason: 'off' }, copies: [copy({ autopilot: false }), copy({ instanceId: 'b' })] })).length === 0, 'no ask to turn on what the site has not switched on');
t = todos(started, { a: { actions: [{ status: 'pending' }, { status: 'executed' }] } }, desk({
  clients: [{ instanceId: 'a', status: 'live', pay: 'past_due', facts: { business: 'Acme' } }, { instanceId: 'a', status: 'ready', pay: 'none', facts: { business: 'Best' } }],
  replies: [{ instance_id: 'a', status: 'new', company: 'Cole Roofs' }, { instance_id: 'a', status: 'sent', company: 'Old' }],
}), { enabled: true, ready: false, started: true, needs: 'review' }, [{ instance_id: 'b', assigned_at: '2026-12-10T00:00:00Z' }, { instance_id: 'b', assigned_at: '2026-11-01T00:00:00Z' }], Date.parse('2026-12-11T00:00:00Z'));
ok(t.map((x) => x.id).join() === 'late-a,ready-a,reply-a,approve-a,lead-b,connect', 'most pressing first: ' + t.map((x) => x.id).join());
ok(t[2].title === 'Cole Roofs replied' && t[3].title === 'Your agent needs an approval', 'handled replies and decided actions are not counted');

ok(csvCells('a,"b, ""c""",d').join('|') === 'a|b, "c"|d', 'quoted cells');
const rows = parsePoolCsv('id,cat,name,city,state,zip,phone,website,email,commercial\nx1,roofing,"Cole, Roofs",Canton,GA,30114,7705550100,https://cole.example,,1\nx2,dentist,No,Canton,GA,1,1,x,,\nx3,hvac,Air,Paris,ZZ,1,1,x,,\nshort,row\n');
ok(rows.length === 1 && rows[0][2] === 'Cole, Roofs' && rows[0].length === 10, 'the header, unknown kinds, unknown states and short lines are left out');
console.log(`needs-you list and company file ok: ${n} checks`);
