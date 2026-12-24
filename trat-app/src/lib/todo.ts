// What waits for the person right now, most pressing first. Read from the server's own records and the approvals saved
// with each business, so the home screen never asks for something already done. Pure, erasable TypeScript, tested in
// scripts/test-todo.mjs.
import type { DeskState, ConnectView } from './deskApi.ts';
import type { Instance } from './instances.ts';
import type { Work } from './work.ts';

export interface Todo {
  id: string;
  title: string;
  /** Which business it is about, when there is more than one. */
  about: string;
  to: string;
  action: string;
}
const many = (n: number, one: string, more: string) => (n === 1 ? one : `${n} ${more}`);

export function todos(started: Record<string, Instance>, work: Record<string, Work>, desk: DeskState | null, connect?: ConnectView | null, leads: { instance_id?: string; assigned_at?: string }[] = [], now = Date.now()): Todo[] {
  const out: Todo[] = [];
  const copies = Object.entries(started).sort((a, b) => a[1].at.localeCompare(b[1].at));
  const name = (id: string) => started[id]?.name ?? '';
  for (const [id] of copies) {
    const late = desk?.clients.filter((c) => c.instanceId === id && c.pay === 'past_due') ?? [];
    if (late.length) out.push({ id: 'late-' + id, title: `${late.length === 1 ? late[0].facts.business || 'A client' : `${late.length} clients`} missed a payment`, about: name(id), to: `/clients?copy=${id}`, action: 'See it' });
    const ready = desk?.clients.filter((c) => c.instanceId === id && c.status === 'ready') ?? [];
    if (ready.length) out.push({ id: 'ready-' + id, title: `${ready.length === 1 ? ready[0].facts.business || 'A new client' : `${ready.length} new clients`} signed up and can go live`, about: name(id), to: `/clients?copy=${id}`, action: 'Open' });
    const replies = desk?.replies.filter((r) => r.instance_id === id && r.status === 'new') ?? [];
    if (replies.length) out.push({ id: 'reply-' + id, title: many(replies.length, `${replies[0].company || replies[0].from_email} replied`, 'shop owners replied'), about: name(id), to: `/prospects?copy=${id}`, action: 'Answer' });
    const fresh = leads.filter((l) => l.instance_id === id && l.assigned_at && now - Date.parse(l.assigned_at) < 3 * 86_400_000).length;
    if (fresh) out.push({ id: 'lead-' + id, title: many(fresh, 'A shop owner asked to hear from you', 'shop owners asked to hear from you'), about: name(id), to: '/leads', action: 'See who' });
    const approve = (work[id]?.actions ?? []).filter((a) => a.status === 'pending').length;
    if (approve) out.push({ id: 'approve-' + id, title: many(approve, 'Your agent needs an approval', 'approvals wait for you'), about: name(id), to: `/run/${id}?tab=agent`, action: 'Review' });
  }
  for (const [id] of copies) {
    const c = desk?.copies.find((x) => x.instanceId === id);
    if (c && c.missing.length === 0 && c.autopilot) continue;
    if (desk && !c) out.push({ id: 'setup-' + id, title: `Set up ${name(id)}`, about: '', to: `/run/${id}`, action: 'Start' });
    else if (c?.missing.length) out.push({ id: 'setup-' + id, title: `Finish setting up ${name(id)}`, about: `${c.missing.length} ${c.missing.length === 1 ? 'step' : 'steps'} left. Next: ${c.missing[0].label}.`, to: `/run/${id}`, action: 'Continue' });
    else if (c && !c.held && desk?.cold.on) out.push({ id: 'pilot-' + id, title: `${name(id)} is ready to start finding clients`, about: '', to: `/run/${id}`, action: 'Turn it on' });
  }
  if (connect?.enabled && !connect.ready && desk?.copies.length) out.push({ id: 'connect', title: connect.needs === 'review' ? 'Stripe is still checking your account' : 'Connect Stripe so clients can pay you', about: '', to: '/clients#payments', action: 'Open' });
  return out;
}
