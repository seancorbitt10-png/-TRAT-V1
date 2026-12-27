// Colour contrast, read from src/index.css. Run: node scripts/test-contrast.mjs
// WCAG 2.2: 4.5:1 for body text, 3:1 for large text and for UI parts such as focus rings and borders of controls.
// A panel's fill runs from black to --surface, its brightest point, so text on panels is measured against --surface.
import { readFileSync } from 'node:fs';
import { BRIGHTEST, PANE } from '../src/lib/background.ts';
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const block = (sel) => {
  const i = css.indexOf(sel + ' {');
  if (i < 0) throw new Error('missing ' + sel);
  return css.slice(i, css.indexOf('}', i));
};
const vars = (b) => Object.fromEntries([...b.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]]));
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
// [foreground, background, minimum, what it is used for]
const PAIRS = [
  ...['bg', 'surface', 'surface-2'].map((b) => ['fg', b, 4.5, 'text']),
  ...['bg', 'surface', 'pop', 'surface-2'].map((b) => ['muted', b, 4.5, 'secondary text']),
  ...['bg', 'surface', 'pop'].map((b) => ['faint', b, 4.5, 'placeholders']),
  ...['bg', 'surface', 'pop'].map((b) => ['purple-text', b, 4.5, 'purple text']),
  ...['bg', 'surface', 'pop'].map((b) => ['neg', b, 4.5, 'warning text']),
  ...['bg', 'surface', 'accent-solid'].map((b) => ['focus', b, 3, 'focus ring']),
  ['purple', 'bg', 3, 'the name in the greeting (large text) and the logo'],
  ['purple', 'surface', 3, 'the name in the greeting (large text) and the logo'],
  ['chart', 'surface', 3, 'chart line'],
  ['edge', 'bg', 3, 'panel edges'],
  ['accent-fg', 'accent-solid', 4.5, 'text on purple buttons'],
  ['accent-fg', 'accent-hover', 4.5, 'text on purple buttons under the pointer'],
];
const themes = { dark: vars(block(':root')) };
let n = 0;
const fails = [];
const rows = [];
for (const [theme, v] of Object.entries(themes)) {
  for (const [f, b, min, use] of PAIRS) {
    n++;
    if (!v[f] || !v[b]) { fails.push(`${theme}: --${f} or --${b} not found`); continue; }
    const r = ratio(v[f], v[b]);
    rows.push(`  ${theme.padEnd(5)} ${('--' + f).padEnd(14)} on --${b.padEnd(13)} ${r.toFixed(2).padStart(5)}:1 (needs ${min}) ${use}`);
    if (r < min) fails.push(`${theme}: --${f} on --${b} is ${r.toFixed(2)}:1, needs ${min}:1 (${use})`);
  }
}
// A photo as the background. Its brightest spot is BRIGHTEST after the shade; the panes let a little of that through.
const grey = (v) => '#' + Math.ceil(v).toString(16).padStart(2, '0').repeat(3);
const panes = [...css.matchAll(/rgba\(3, 3, 3, (0\.\d+)\)/g)].map((m) => Number(m[1]));
n++;
if (panes.length < 2 || panes.some((x) => x !== PANE)) fails.push(`photo: the panes in index.css must be ${PANE} dark, as in background.ts`);
// The phone's logo and buttons stand on the background with nothing behind them; the logo's own dark edge keeps it clear.
n++;
const bars = [...css.matchAll(/[^\n}]*\.topbar[^{]*\{[^}]*\}/g)].map((m) => m[0]);
if (bars.some((b) => /background/.test(b)) || !bars.some((b) => /\[role='img'\] svg \{[^}]*drop-shadow\([^)]*rgba\(0, 0, 0/.test(b))) fails.push('photo: the top of the phone layout has no bar of its own, and the logo has a dark edge');
const PHOTO = { photo: grey(BRIGHTEST), pane: grey(BRIGHTEST * (1 - PANE) + 3 * PANE) };
for (const [f, b, min, use] of [['fg', 'photo', 4.5, 'headings on a photo'], ['muted', 'photo', 4.5, 'the line under a heading on a photo'], ...['fg', 'muted', 'faint', 'purple-text', 'neg'].map((x) => [x, 'pane', 4.5, 'text on a pane over a photo']), ['purple', 'pane', 3, 'the name in the greeting, over a photo'], ['purple', 'bg', 3, 'the "$" against its own dark edge'], ['chart', 'pane', 3, 'chart line over a photo'], ['focus', 'photo', 3, 'focus ring on a photo']]) {
  n++;
  const r = ratio(themes.dark[f], PHOTO[b] ?? themes.dark[b]);
  rows.push(`  look  ${('--' + f).padEnd(14)} on ${b.padEnd(15)} ${r.toFixed(2).padStart(5)}:1 (needs ${min}) ${use}`);
  if (r < min) fails.push(`look: --${f} on the ${b} is ${r.toFixed(2)}:1, needs ${min}:1 (${use})`);
}
if (process.argv.includes('--table')) console.log(rows.join('\n'));
if (fails.length) { console.error(fails.map((m) => '  x ' + m).join('\n')); process.exit(1); }
console.log(`contrast ok: ${n} checks`);
