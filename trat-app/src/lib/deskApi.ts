// The browser side of the AI desk (/api/desk). Every check happens again on the server.
import { call } from './agent';
import type { ClientFacts } from './desk';

export interface DeskClient { id: string; bizId: string; instanceId: string; status: 'draft' | 'ready' | 'live' | 'paused'; facts: Partial<ClientFacts>; leadAddress: string; webhook: string; intakeLink: string; created: string }
export interface DeskLead { id: string; client_id: string; status: string; name: string; email: string; phone: string; message: string; source: string; followups: number; next_at: string | null; urgent: boolean; summary: string; created_at: string }
export interface DeskMessage { lead_id: string; kind: 'reply' | 'followup' | 'draft'; subject: string; body: string; created_at: string }
export interface ProspectReply { id: string; business_id: string; from_email: string; subject: string; text: string; kind: string; summary: string; draft: string; status: 'new' | 'sent' | 'closed'; created_at: string }
export interface DeskState {
  sending: boolean;
  inbound: boolean;
  autoReply: boolean;
  owned: number;
  caps: { clients: number; deskAiPerMonth: number; deskAiLeft: number | null };
  clients: DeskClient[];
  leads: DeskLead[];
  messages: DeskMessage[];
  replies: ProspectReply[];
  signupLinks: Record<string, string>;
  replyAddress: string;
}

export async function getDesk(token: string): Promise<DeskState | { error: string }> {
  const r = await call('/api/desk?op=desk', 'GET', token);
  return r.ok && Array.isArray(r.j.clients) ? (r.j as DeskState) : { error: String(r.j.error || 'failed') };
}
const post = async (op: string, token: string, body: unknown) => {
  const r = await call('/api/desk?op=' + op, 'POST', token, body);
  return r.ok ? { ok: true as const, j: r.j } : { ok: false as const, error: String(r.j.error || 'failed'), j: r.j };
};
export const saveClient = (token: string, body: { id?: string; bizId: string; instanceId: string; facts: Partial<ClientFacts>; status?: string }) => post('client-save', token, body);
export const removeClient = (token: string, id: string) => post('client-remove', token, { id });
export const setLeadStatus = (token: string, id: string, status: string) => post('lead-status', token, { id, status });
export const testLead = (token: string, bizId: string, facts: Partial<ClientFacts>, message: string) => post('test-lead', token, { bizId, facts, message });
export const signupLink = (token: string, bizId: string, instanceId: string) => post('signup-link', token, { bizId, instanceId });
export const approveSequence = (token: string, body: { bizId: string; to: string; subject: string; emails: string[]; sender: unknown; website?: string }) => post('seq-approve', token, body);
export const sendReply = (token: string, id: string, body: string) => post('reply-send', token, { id, body });
export const closeReply = (token: string, id: string) => post('reply-close', token, { id });

/** The public sign-up form. No sign-in. */
export async function getIntake(t: string): Promise<{ business: string; lead: string; done: boolean; facts: Partial<ClientFacts> } | { error: string }> {
  const r = await call('/api/desk?op=intake&t=' + encodeURIComponent(t), 'GET', '');
  return r.ok ? (r.j as never) : { error: String(r.j.error || 'failed') };
}
export const sendIntake = (t: string, facts: Partial<ClientFacts>) => post('intake', '', { t, facts });

export const DESK_ERR: Record<string, string> = {
  full: 'You have as many clients as your businesses allow. Buy another copy of the business to add more.',
  monthly_limit: "This month's AI allowance for your businesses is used up. It resets on the 1st, or buy another copy to add more.",
  limit_check_failed: "I couldn't check your allowance, so nothing ran. Try again in a minute.",
  check_failed: "I couldn't check that, so nothing changed. Try again in a minute.",
  save_failed: "I couldn't save that. Try again in a minute.",
  read_failed: "I couldn't load your desk. Try again in a minute.",
  not_available: 'The desk turns on once the database key is set up for this site.',
  sign_in_required: 'Please sign in again.',
  taken: 'Another $TRAT operator running this business is already talking to this company, so it is off limits for now.',
  unsubscribed: 'This address unsubscribed, so it will not be emailed.',
  already_queued: 'A sequence to this address is already scheduled.',
  sender_incomplete: 'Fill in your name and mailing address in Your email details first.',
  bad_email: "That email address doesn't look right.",
  sending_off: 'Sending is off right now, so nothing was sent.',
  ai_unavailable: "The AI isn't connected yet, so I can't write this right now.",
  looks_like_secret: 'That looks like it has a password or key in it, so it was not saved.',
  network: "I couldn't reach the server. Check your connection and try again.",
};
export const deskError = (code: string) => DESK_ERR[code] ?? 'Something went wrong. Try again in a moment.';
