// Legal drafts and data export. Run: node scripts/test-legal.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { buildExport } from '../src/lib/exportData.ts';
let n = 0;
const fails = [];
const ok = (c, m) => { n++; if (!c) fails.push(m); };
const dir = new URL('../docs/legal/', import.meta.url);
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Every legal page says it is a draft, near the top.
for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) {
  const head = readFileSync(new URL(f, dir), 'utf8').split('\n').slice(0, 4).join('\n');
  ok(head.includes('Draft — not yet reviewed by a lawyer'), `docs/legal/${f} must start with the draft notice`);
}
for (const f of ['privacy.md', 'terms.md', 'ai-use.md', 'lawyer-brief.md']) ok(readdirSync(dir).includes(f), `docs/legal/${f} is missing`);
// The terms say plainly there is no promise of income.
ok(/No promise of income/.test(read('../docs/legal/terms.md')), 'terms must say there is no promise of income');
ok(/AI can be wrong|AI makes mistakes/.test(read('../docs/legal/ai-use.md')), 'AI page must say AI can be wrong');

// The app shows the three pages, reachable before sign-in, and links them from sign-in and Settings.
const legal = read('../src/pages/Legal.tsx');
for (const id of ['privacy', 'terms', 'ai-use']) ok(legal.includes(`id: '${id}'`), `Legal page ${id} not registered`);
ok(legal.includes('Draft — not yet reviewed by a lawyer.'), 'Legal page must show the draft banner');
const app = read('../src/App.tsx');
ok(app.includes('path="legal/:page"') && app.includes("pathname.startsWith('/legal/')"), 'legal routes must work without signing in');
ok(read('../src/components/AuthScreen.tsx').includes('<LegalLinks'), 'sign-in screen must link the legal pages');
ok(read('../src/pages/Settings.tsx').includes('<LegalLinks'), 'Settings must link the legal pages');
// Nobody is asked to agree to unreviewed terms.
ok(!/agree to|I accept/i.test(read('../src/components/AuthScreen.tsx')), 'sign-up must not ask people to accept draft terms');

// Export: whole app state, account id and email only (never tokens).
const state = { name: 'Sam', started: { 'newsletter-management': { at: 1 } }, chat: [{ role: 'user', text: 'hi' }] };
const session = { id: 'u1', email: 's@example.com', access_token: 'tok', refresh_token: 'ref' };
const e = buildExport(state, { id: session.id, email: session.email }, [{ id: 'abcdefgh', image: 'data:x', shade: 1 }], new Date('2026-12-16T00:00:00Z'));
ok(e.format === 'trat-export-v1' && e.exportedAt === '2026-12-16T00:00:00.000Z', 'export header');
ok(e.photos.length === 1 && e.photos[0].image === 'data:x', 'export holds the background photos');
ok(JSON.stringify(e.data) === JSON.stringify(state), 'export holds the whole app state');
ok(!JSON.stringify(e).includes('tok') && !JSON.stringify(e).includes('ref'), 'export never holds tokens');
ok(buildExport(state, null).account === null, 'export works signed out');

if (fails.length) { console.error(fails.map((m) => '  x ' + m).join('\n')); process.exit(1); }
console.log(`legal and export ok: ${n} checks`);
