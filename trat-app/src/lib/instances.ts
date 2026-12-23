// Business instances: a person can run up to MAX_BUSINESSES copies of businesses (each paid copy is billed on its own), including two of the same one
// (for example two areas or trades). Each copy has its own id, chat, drafts and progress.
// Pure functions only, so the server, the tests and the browser share them. Erasable TypeScript only.

/** How many businesses one person can run at once. Shared by the UI, the sync and the server. */
export const MAX_BUSINESSES = 25;
/** Saved-state format. 1 = keyed by business id (one copy each). 2 = keyed by instance id. */
export const STATE_VERSION = 2;

export interface Instance {
  /** When this copy was started (ISO). */
  at: string;
  /** Which blueprint this copy runs. */
  bizId: string;
  /** Display name, like "Missed-call recovery" or "Missed-call recovery 2". */
  name: string;
  /** Who this copy serves, if the person said. */
  niche?: string;
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const ID_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;

/**
 * Turns saved "started" data from any version into instances.
 * Version 1 kept one entry per business, keyed by the business id. Those keep their key as the instance id,
 * so their chat, drafts and inbox notes (also keyed by that id) carry over untouched.
 */
export function migrateStarted(raw: unknown, nameOf: (bizId: string) => string | undefined): Record<string, Instance> {
  const out: Record<string, Instance> = {};
  if (!isObj(raw)) return out;
  for (const [id, v] of Object.entries(raw)) {
    if (!ID_RE.test(id) || !isObj(v)) continue;
    const bizId = typeof v.bizId === 'string' && ID_RE.test(v.bizId) ? v.bizId : id;
    const base = nameOf(bizId);
    if (!base) continue; // blueprint no longer exists (parked or removed): leave it out of the running list
    out[id] = {
      at: typeof v.at === 'string' ? v.at : new Date(0).toISOString(),
      bizId,
      name: typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 80) : base,
      ...(typeof v.niche === 'string' && v.niche.trim() ? { niche: v.niche.trim().slice(0, 120) } : {}),
    };
  }
  return out;
}

export const instanceCount = (started: Record<string, Instance>) => Object.keys(started).length;
export const canStart = (started: Record<string, Instance>, max = MAX_BUSINESSES) => instanceCount(started) < max;

/** Lowest free copy number for this blueprint: 1 for the first, then 2, 3 ... */
function copyNumber(started: Record<string, Instance>, bizId: string, base: string): number {
  const used = new Set<number>();
  for (const i of Object.values(started)) {
    if (i.bizId !== bizId) continue;
    if (i.name === base) used.add(1);
    const m = new RegExp('^' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' (\\d+)$').exec(i.name);
    if (m) used.add(Number(m[1]));
  }
  let n = 1;
  while (used.has(n)) n++;
  return n;
}

/** Adds a copy of a business. Refuses at the cap. The first copy keeps the plain business id and name. */
export function addInstance(
  started: Record<string, Instance>,
  bizId: string,
  baseName: string,
  now: string,
  niche?: string,
  rand: () => string = () => Math.random().toString(36).slice(2, 8),
  max = MAX_BUSINESSES,
): { started: Record<string, Instance>; id: string } | { error: 'limit' } {
  if (!canStart(started, max)) return { error: 'limit' };
  const n = copyNumber(started, bizId, baseName);
  let id = started[bizId] ? `${bizId}-${rand()}` : bizId;
  while (started[id]) id = `${bizId}-${rand()}`;
  const inst: Instance = { at: now, bizId, name: n === 1 ? baseName : `${baseName} ${n}`, ...(niche?.trim() ? { niche: niche.trim().slice(0, 120) } : {}) };
  return { started: { ...started, [id]: inst }, id };
}

/** Keeps at most `max` copies, oldest first, so tampered or old data can never go over the cap. */
export function clampInstances(started: Record<string, Instance>, max = MAX_BUSINESSES): { started: Record<string, Instance>; dropped: string[] } {
  const ids = Object.keys(started).sort((a, b) => started[a].at.localeCompare(started[b].at) || a.localeCompare(b));
  const keep = ids.slice(0, max);
  return { started: Object.fromEntries(keep.map((id) => [id, started[id]])), dropped: ids.slice(max) };
}

/** Which copy a route or chat bar should talk to: the one named, else the most recently started. */
export function pickInstance(started: Record<string, Instance>, preferred?: string): string | undefined {
  if (preferred && started[preferred]) return preferred;
  return Object.entries(started).sort((a, b) => b[1].at.localeCompare(a[1].at))[0]?.[0];
}
