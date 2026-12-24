// Reads the company list file on the site owner's own computer, so the big file is never uploaded whole. Columns, in
// order: id, category, name, city, state, zip, phone, website, email, commercial. Pure, erasable TypeScript, tested in
// scripts/test-cold.mjs.
import { POOL_CATS, US_STATES } from './campaign.ts';

export const POOL_BATCH = 1000;
export type PoolLine = string[];
/** One CSV line into its cells. Handles quoted cells with commas and doubled quotes. */
export function csvCells(line: string): string[] {
  if (!line.includes('"')) return line.split(',');
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { out.push(cell); cell = ''; }
    else cell += ch;
  }
  out.push(cell);
  return out;
}
/** The usable rows of the file. Lines with another shape, an unknown category or no state are left out. */
export function parsePoolCsv(text: string): PoolLine[] {
  const out: PoolLine[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    const c = csvCells(line);
    if (c.length < 9 || !c[0] || !c[2] || !POOL_CATS.includes(c[1] as never) || !US_STATES[c[4]]) continue;
    out.push(c.slice(0, 10));
  }
  return out;
}
