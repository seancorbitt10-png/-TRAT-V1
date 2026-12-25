import type { CopyView, DeskState } from './deskApi';

/** What one business is doing right now, in a few words. */
export function copyStatus(c: CopyView | undefined, desk: DeskState | null, paused: boolean): { text: string; tone: '' | 'tag-pos' | 'tag-you' } {
  if (paused) return { text: 'Paused', tone: '' };
  if (!desk) return { text: 'Not checked', tone: '' };
  if (c?.held) return { text: 'In legal review', tone: '' };
  if (!c || c.missing.length) return { text: c ? `${c.missing.length} setup ${c.missing.length === 1 ? 'step' : 'steps'} left` : 'Not set up', tone: 'tag-you' };
  if (!desk.cold.on) return { text: 'Ready, email not switched on', tone: '' };
  if (!c.autopilot) return { text: 'Ready to start', tone: 'tag-you' };
  if (!c.boxes.some((b) => b.status === 'ready')) return { text: c.boxes.length ? 'Inbox warming up' : 'Waiting for an inbox', tone: '' };
  return { text: 'Finding clients', tone: 'tag-pos' };
}
