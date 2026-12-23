import { useApp } from './store';
import { DESK_PROFILES } from './desk';
import type { Instance } from './instances';

/** The operator's running copies of open businesses, oldest first. */
export function useCopies(): [string, Instance][] {
  const { state } = useApp();
  return Object.entries(state.started)
    .filter(([, i]) => i.bizId in DESK_PROFILES)
    .sort((a, b) => a[1].at.localeCompare(b[1].at));
}

/** Which copy a page shows: the one in the address (?copy=…), or the oldest. */
export function pickCopy(copies: [string, Instance][], wanted: string | null): string {
  return copies.find(([id]) => id === wanted)?.[0] ?? copies[0]?.[0] ?? '';
}
