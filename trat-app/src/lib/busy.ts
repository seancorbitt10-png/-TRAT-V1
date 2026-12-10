// Which businesses the agent is working on right now, shared by every place that shows a chat.
import { useSyncExternalStore } from 'react';

let busy: ReadonlySet<string> = new Set();
const subs = new Set<() => void>();
export function setBusy(id: string, on: boolean) {
  const n = new Set(busy);
  if (on) n.add(id);
  else n.delete(id);
  busy = n;
  subs.forEach((f) => f());
}
export function useBusy(id: string | undefined): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => (id ? busy.has(id) : false),
  );
}
