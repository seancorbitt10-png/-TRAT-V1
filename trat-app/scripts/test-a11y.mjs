// Accessibility and screen states, checked from source. Run: node scripts/test-a11y.mjs
// Colour contrast has its own script (test-contrast.mjs). Real-browser checks live in e2e/ (npm run test:e2e).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
let n = 0;
const fails = [];
const ok = (c, m) => { n++; if (!c) fails.push(m); };
const root = new URL('../', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');
const walk = (d) => readdirSync(join(root, d)).flatMap((f) => (statSync(join(root, d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const tsx = walk('src').filter((f) => f.endsWith('.tsx'));

// 1. Every input, select and textarea has a name a screen reader can read: inside a <label>, or aria-label(ledby).
for (const f of tsx) {
  const s = read(f);
  for (const m of s.matchAll(/<(input|select|textarea)\b(?:=>|[^>])*>/g)) {
    const tag = m[0];
    const before = s.slice(0, m.index);
    const inLabel = before.lastIndexOf('<label') > before.lastIndexOf('</label>') || before.lastIndexOf('<Label') > before.lastIndexOf('</Label>'); // <Label> in ui.tsx draws a real <label>
    ok(inLabel || /aria-label(ledby)?=/.test(tag), `${f}: <${m[1]}> has no label: ${tag.slice(0, 80)}`);
  }
  // Icon-only buttons need a name too.
  for (const m of s.matchAll(/<button\b([^>]*)>\s*<([A-Z][A-Za-z]+) [^>]*\/>\s*<\/button>/g)) ok(/aria-label=/.test(m[1]), `${f}: icon-only button without aria-label (${m[2]})`);
}

// 2. Keyboard focus is always visible.
const css = read('src/index.css');
ok(/:focus-visible\s*{[^}]*outline:\s*2px solid/.test(css), 'a visible :focus-visible outline must exist');

// 3. Reduced motion: every CSS animation and the hover lift stop; JS animations check the setting.
const reduced = [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) {([\s\S]*?)\n}/g)].map((m) => m[1]).join('\n');
for (const m of css.matchAll(/\n([^\n{}@]+?)\s*{[^}]*\banimation:\s*(?!none)[^;]+;/g)) {
  const sel = m[1].trim().split(/[\s:]/)[0];
  ok(reduced.includes(sel), `animation on ${m[1].trim()} has no reduced-motion override`);
}
ok(/\.biz-card:hover\s*{\s*transform:\s*none/.test(reduced), 'card hover lift must stop under reduced motion');
for (const f of tsx) {
  const s = read(f);
  if (/requestAnimationFrame|rotateX|rotateY/.test(s)) ok(s.includes("prefers-reduced-motion: reduce"), `${f} animates without checking reduced motion`);
}

// The gliding row of business cards rests under the pointer, a finger and the keyboard, and its second round of cards is hidden from screen readers and Tab.
const row = read('src/components/CardRow.tsx');
ok(row.includes("matchMedia('(prefers-reduced-motion: reduce)')") && row.includes('over.current') && row.includes('onTouchStart') && row.includes(':focus-visible'), 'the row of cards must stand still when someone needs it to');
ok(/copy \? \{ 'aria-hidden': true, tabIndex: -1/.test(read('src/pages/Dashboard.tsx')), 'the second round of cards must be hidden from screen readers and Tab');
ok(read('src/components/BackgroundPicker.tsx').includes('Move the business cards'), 'the moving row can be switched off');

// 4. Chats are announced as they grow.
for (const f of ['src/components/BusinessChat.tsx', 'src/components/BottomChat.tsx']) ok(/role="log" aria-live="polite"/.test(read(f)), `${f}: chat must be role=log aria-live=polite`);
ok(read('src/components/BusinessChat.tsx').includes('sr-only'), 'chat bubbles must say who is talking to screen readers');

// 5. Screen states: loading, empty, error, offline, AI paused.
const chat = read('src/components/BusinessChat.tsx');
ok(chat.includes('Working on it...') && chat.includes('role="status"'), 'loading state in the chat');
ok(chat.includes("Your agent hasn't started yet.") && chat.includes('Nothing yet.'), 'empty states in the chat and saved work');
const agent = read('src/lib/agent.ts');
for (const code of ['network', 'timeout', 'upstream_busy', 'not_configured', 'daily_limit', 'paused', 'user_paused']) ok(agent.includes(`case '${code}'`), `plain error message for ${code}`);
const layout = read('src/components/Layout.tsx');
ok(layout.includes('useOnline()') && layout.includes("You're offline."), 'offline banner');
ok(layout.includes('Everything is paused, so the AI is off'), 'AI paused banner');
ok(/key === 'Escape'/.test(layout) && layout.includes('aria-modal="true"'), 'mobile menu closes with Escape and is a modal');
const bottom = read('src/components/BottomChat.tsx');
ok(bottom.includes('const off = state.paused || !online') && (bottom.match(/disabled=\{off\}/g) ?? []).length === 2 && bottom.includes('disabled={off || !!reading}') && bottom.includes('disabled={busy || off || !!reading}'), 'chat bar is off while paused or offline, and says why');
ok(bottom.includes("'Start a business to unlock the agent'") && bottom.includes('const locked = !bizId && !off') && bottom.includes('onClick={locked ? unlock : undefined}'), 'before the first business the chat bar can be pressed and says what unlocks it');
ok(read('src/lib/useAgent.ts').includes('if (!isOnline()) return say('), 'no AI call is attempted offline');
ok(read('src/pages/Run.tsx').includes('not found') || /couldn.t find|isn.t running/i.test(read('src/pages/Run.tsx')), 'run page has a not-found state');

// 6. Small screens: the chat bar sits below the scrolling page, never on top of it.
ok(/<main [^>]*className="[^"]*flex-1[^"]*overflow-y-auto[^"]*">[\s\S]*?<\/main>\s*<BottomChat \/>/.test(layout), 'chat bar must follow <main> in the column, not overlay it');
ok(!/className="[^"]*\b(fixed|absolute)\b/.test(bottom.split('return (')[1].split('\n')[1]), 'chat bar form must not be fixed or absolute');
ok(/max-h-\[26vh\]/.test(bottom), 'opened chat preview is capped so the page stays usable on phones');

if (fails.length) { console.error(fails.map((m) => '  x ' + m).join('\n')); process.exit(1); }
console.log(`accessibility and states ok: ${n} checks`);
