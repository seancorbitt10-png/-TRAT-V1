// What every platform adapter looks like. The agent can only PROPOSE one of these actions; a person approves each one
// before the server runs it. Erasable TypeScript only.
import type { Fetch } from '../provider.ts';

/** Checks and cleans an action's input. Returns the clean input, or a short reason it was refused. */
export type Check = (input: unknown) => Record<string, unknown> | string;

export interface ActionDef {
  /** Plain label for the approval card, like "Create a campaign draft". */
  label: string;
  /** True when running it reaches customers or the public (sending email, importing contacts). */
  customerFacing: boolean;
  check: Check;
  /** One sentence for the approval card: what will happen and to whom. Built from the checked input only. */
  describe: (input: Record<string, unknown>) => string;
}

export type RunResult = { ok: true; result: Record<string, unknown> } | { ok: false; error: string };

export interface ProviderAdapter {
  id: string;
  name: string;
  actions: Record<string, ActionDef>;
  /** Checks a secret with a read-only call. Never stores or returns it. */
  verify: (secret: string, doFetch: Fetch) => Promise<'ok' | 'invalid' | 'unreachable'>;
  run: (action: string, input: Record<string, unknown>, secret: string, doFetch: Fetch) => Promise<RunResult>;
}

// Small checkers shared by adapters. No dependencies.
export const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
export const str = (x: unknown, max: number, min = 1): string | null => (typeof x === 'string' && x.trim().length >= min && x.length <= max ? x.trim() : null);
export const EMAIL_RE = /^[^\s@<>"',;]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
/** Exactly these keys, nothing else, so extra fields cannot ride along into a request. */
export const onlyKeys = (o: Record<string, unknown>, keys: string[]) => Object.keys(o).every((k) => keys.includes(k));
