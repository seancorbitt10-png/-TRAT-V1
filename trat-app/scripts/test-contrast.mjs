// Colour contrast for both themes, read from src/index.css. Run: node scripts/test-contrast.mjs
// WCAG 2.2: 4.5:1 for body text, 3:1 for large text and for UI parts such as focus rings and borders of controls.
// Panels are slightly see-through over the page background, so text is measured against the theme background.
import { readFileSync } from 'node:fs';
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
  ['fg', 'bg', 4.5, 'body text'],
  ['muted', 'bg', 4.5, 'secondary text'],
  ['gold', 'bg', 4.5, 'gold text and icons on the page'],
  ['gold', 'bg', 3, 'focus ring'],
  ['pos', 'bg', 4.5, 'positive text'],
  ['neg', 'bg', 4.5, 'warning text and the delete button'],
  ['accent-fg', 'accent-solid', 4.5, 'text on gold buttons'],
  ['plan-pro', 'bg', 3, 'approval card border and icon'],
  ['chart', 'bg', 3, 'chart lines'],
];
const themes = { dark: vars(block("[data-theme='dark']")), light: vars(block("[data-theme='light']")) };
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
if (process.argv.includes('--table')) console.log(rows.join('\n'));
if (fails.length) { console.error(fails.map((m) => '  x ' + m).join('\n')); process.exit(1); }
console.log(`contrast ok: ${n} checks across dark and light themes`);
