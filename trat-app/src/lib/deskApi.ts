// The browser side of the AI desk (/api/desk). Every check happens again on the server.
import { call } from './agent';
import type { ClientFacts } from './desk';
import type { Campaign } from './campaign';
import type { Sender } from './outreach';
import type { StatRow } from './activity';
export type { StatRow };

export interface DeskClient { id: string; bizId: string; instanceId: string; status: 'draft' | 'ready' | 'live' | 'paused'; facts: Partial<ClientFacts>; leadAddress: string; webhook: string; intakeLink: string; created: string; price: number | null; pay: 'none' | 'active' | 'past_due' | 'cancelling' | 'cancelled'; liveSince: string | null }
export interface DeskLead { id: string; client_id: string; status: string; name: string; email: string; phone: string; message: string; source: string; followups: number; next_at: string | null; urgent: boolean; summary: string; created_at: string }
export interface DeskMessage { lead_id: string; kind: 'reply' | 'followup' | 'draft'; subject: string; body: string; created_at: string }
export interface CompanyReply { id: string; business_id: string; instance_id: string; company: string; from_email: string; subject: string; text: string; kind: string; summary: string; draft: string; status: 'new' | 'sent' | 'closed'; created_at: string }
export interface QueueItem { id: string; instance_id: string; company: string; city: string; website: string; step: number; status: 'queued' | 'done' | 'stopped'; stop_reason: string; next_at: string | null; last_sent_at: string | null; source: 'you' | 'autopilot'; created_at: string }
/** The settings of one business copy, as the server keeps them. */
export interface CopyView {
  instanceId: string; bizId: string; state: string; places: string; salesCall: boolean; price: number | null; sender: Sender;
  campaign: Campaign | null; campaignAt: string | null; suggested: Campaign; autopilot: boolean; autoReply: boolean; inboxes: number;
  buyLeads: boolean; leadsMax: number; links: { booking: string; signup: string }; missing: { key: string; label: string }[]; entitled: boolean; held: boolean;
  boxes: { email: string; status: 'ready' | 'warming' | 'paused' | 'failed'; readyAt: string }[];
}
export interface DeskState {
  sending: boolean;
  inbound: boolean;
  cold: { on: true; may: boolean } | { on: false; reason: string };
  paidLeads: { price: number } | null;
  databaseOld: boolean;
  admin: boolean;
  owned: number;
  caps: { clients: number; deskAiPerMonth: number; deskAiLeft: number | null };
  clients: DeskClient[];
  leads: DeskLead[];
  messages: DeskMessage[];
  copies: CopyView[];
  queue: QueueItem[];
  replies: CompanyReply[];
  signupLinks: Record<string, string>;
  replyAddress: string;
}

export async function getDesk(token: string): Promise<DeskState | { error: string }> {
  const r = await call('/api/desk?op=desk', 'GET', token);
  return r.ok && Array.isArray(r.j.clients) ? (r.j as DeskState) : { error: String(r.j.error || 'failed') };
}
export async function getStats(token: string): Promise<StatRow[] | null> {
  const r = await call('/api/desk?op=stats', 'GET', token);
  return r.ok && Array.isArray(r.j.rows) ? (r.j.rows as StatRow[]) : null;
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
export const approveSequence = (token: string, body: { instanceId: string; to: string; subject: string; emails: string[]; company?: string; city?: string; website?: string }) => post('seq-approve', token, body);
export const saveCopy = (token: string, body: { instanceId: string; bizId: string; state?: string; places?: string; salesCall?: boolean; price?: number; sender?: Partial<Sender> }) => post('copy-save', token, body);
export const switchCopy = (token: string, body: { instanceId: string; autopilot?: boolean; autoReply?: boolean; buyLeads?: boolean; leadsMax?: number; agree?: boolean }) => post('copy-switch', token, body);
export const setInboxes = (token: string, body: { instanceId: string; inboxes: number; agree?: boolean }) => post('copy-inboxes', token, body);
export const removeCopy = (token: string, instanceId: string) => post('copy-remove', token, { instanceId });
export const draftCampaign = (token: string, instanceId: string, wish: string) => post('campaign-draft', token, { instanceId, wish });
export const approveCampaign = (token: string, instanceId: string, campaign: Campaign) => post('campaign-approve', token, { instanceId, campaign });
export interface Company { id: string; name: string; city: string; state: string; zip: string; phone: string; website: string; hasEmail: boolean }
export const findCompanies = (token: string, instanceId: string, places?: string) => post('find', token, { instanceId, ...(places === undefined ? {} : { places }) });
export const queueCompanies = (token: string, instanceId: string, ids: string[]) => post('queue-add', token, { instanceId, ids });
export const reportLead = (token: string, id: string, why: string) => post('lead-report', token, { id, why });
export interface ConnectView { enabled: boolean; ready?: boolean; started?: boolean; needs?: '' | 'details' | 'review'; payments?: { amount_cents: number; fee_cents: number; paid_at: string; client_id: string | null }[] }
export async function getConnect(token: string): Promise<ConnectView | null> {
  const r = await call('/api/desk?op=connect', 'GET', token);
  return r.ok ? (r.j as ConnectView) : null;
}
export const startConnect = (token: string) => post('connect-start', token, {});
export const admin = {
  get: async (token: string) => call('/api/desk?op=admin', 'GET', token),
  post: (token: string, op: 'admin-inboxes' | 'admin-inbox' | 'admin-pool' | 'admin-request', body: unknown) => post(op, token, body),
};
export const sendReply = (token: string, id: string, body: string) => post('reply-send', token, { id, body });
export const closeReply = (token: string, id: string) => post('reply-close', token, { id });

/** The public sign-up page of a client. No sign-in; the token in the link is the key. */
export interface IntakeInfo { business: string; lead: string; pitch: string; by: { name: string; company: string }; price: number | null; canPay: boolean; held: boolean; done: boolean; status: string; pay: string; leadAddress: string; facts: Partial<ClientFacts> }
export async function getIntake(t: string): Promise<IntakeInfo | { error: string }> {
  const r = await call('/api/desk?op=intake&t=' + encodeURIComponent(t), 'GET', '');
  return r.ok ? (r.j as IntakeInfo) : { error: String(r.j.error || 'failed') };
}
export const sendIntake = (t: string, facts: Partial<ClientFacts>) => post('intake', '', { t, facts });
export const endIntake = (t: string) => post('intake', '', { t, end: true });

export const DESK_ERR: Record<string, string> = {
  full: 'You have as many clients as your businesses allow. Buy another copy of the business to add more.',
  monthly_limit: "This month's AI allowance for your businesses is used up. It resets on the 1st, or buy another copy to add more.",
  limit_check_failed: "I couldn't check your allowance, so nothing ran. Try again in a minute.",
  check_failed: "I couldn't check that, so nothing changed. Try again in a minute.",
  save_failed: "I couldn't save that. Try again in a minute.",
  read_failed: "I couldn't load your desk. Try again in a minute.",
  not_available: 'The desk turns on once the database key is set up for this site.',
  sign_in_required: 'Please sign in again.',
  taken: 'Someone on $TRAT contacted this company recently, so it is off limits for now.',
  unsubscribed: 'This address unsubscribed, so it will not be emailed.',
  already_queued: 'A sequence to this address is already scheduled.',
  sender_incomplete: 'Fill in your name and mailing address in Your email details first.',
  bad_email: "That email address doesn't look right.",
  needs_database: 'The site owner has to update the database before this works. Nothing was changed.',
  needs_lawyer: 'This business is on hold until a lawyer has reviewed it.',
  needs_payment: 'With client payments on, a client goes live by paying on their own page. Send them their link.',
  not_ready: 'Finish the setup steps first.',
  set_up_first: 'Finish the setup of this business first.',
  pick_state: 'Pick the state this business works in first.',
  search_limit: "This month's company searches for your businesses are used up. They reset on the 1st.",
  queue_full: 'There are already 100 companies waiting for their first email. Let those go out first.',
  bad_price: 'Set a monthly price between $20 and $5,000.',
  agree_first: 'Confirm the price first.',
  inboxes_off: 'Extra inboxes go on sale once billing is set up for this site.',
  billing_off: 'Extra inboxes go on sale once billing is set up for this site.',
  no_subscription: 'Buy the business first, then add inboxes to it.',
  payment_failed: 'Stripe could not charge your card, so nothing changed. Update it in Settings, Manage billing.',
  stripe_error: 'Stripe could not be reached, so nothing changed. Try again in a minute.',
  has_clients: 'This business still has live clients. Pause or remove them first, so nobody loses their service by surprise.',
  inbox_gone: 'The inbox that wrote to them is no longer yours, so this cannot be sent from here.',
  daily_limit: "Today's sending limit for this inbox is reached. It goes out tomorrow.",
  not_found: 'That is no longer there. Refresh the page.',
  already_reported: 'You already reported this one.',
  too_late: 'An enquiry can be reported within 14 days.',
  empty_reply: 'The AI answer was not usable, so nothing changed. Try again.',
  sending_off: 'Sending is off right now, so nothing was sent.',
  ai_unavailable: "The AI isn't connected yet, so I can't write this right now.",
  looks_like_secret: 'That looks like it has a password or key in it, so it was not saved.',
  network: "I couldn't reach the server. Check your connection and try again.",
};
export const deskError = (code: string) => DESK_ERR[code] ?? 'Something went wrong. Try again in a moment.';
