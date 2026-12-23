import type { Business } from '../types';
import type { PlayTask } from './playbook';
import type { ActionCard, Msg } from './work';

/** How many recent chat turns go with each message. The server keeps the same number (AL.history). */
export const HISTORY_TURNS = 6;

/** Server answers the UI knows how to explain. */
export class AgentError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export function plainAgentError(code: string): string {
  switch (code) {
    case 'sign_in_required':
      return 'Please sign in again to keep working.';
    case 'sign_in_not_set_up':
      return "The agent turns on once sign-in is set up, so only signed-in people can use it. Nothing was sent.";
    case 'rate_limited':
    case 'daily_limit':
      return "You've reached today's limit for the agent. Try again tomorrow, or come back later.";
    case 'limit_check_failed':
      return "I couldn't check today's usage, so I didn't send this to the AI. Try again in a minute.";
    case 'user_paused':
      return 'Your account is paused by your own kill switch. Turn it off in Settings to continue.';
    case 'paused':
      return 'The agent is paused right now. Nothing was changed.';
    case 'not_configured':
      return "The AI isn't connected yet, so I can't write this right now. The owner needs to finish setup.";
    case 'upstream_refused':
      return 'The AI service turned this request down because of a setup problem on our side. Nothing was changed. Try again later.';
    case 'upstream_busy':
      return 'The AI service is busy right now. Wait a minute and send your message again.';
    case 'timeout':
      return 'The AI took too long to answer, so I stopped waiting. Send your message again, or ask for something shorter.';
    case 'empty_reply':
      return 'The AI came back with an empty answer. Send your message again; if it keeps happening, ask for something shorter.';
    case 'network':
      return "I couldn't reach the server. Check your internet connection and try again.";
    case 'too_long':
      return 'That message is too long. Shorten it and try again.';
    case 'upstream_error':
      return 'The AI service had a problem and sent no answer. Nothing was changed. Try again in a moment.';
    default:
      return 'Something went wrong on my side. Try again in a moment.';
  }
}

/** Directions for a task, taken from the blueprint steps it points to. */
export function taskDirections(b: Business, t: PlayTask): string[] {
  const out: string[] = [];
  for (const id of t.fromSteps ?? []) {
    const s = b.steps.find((x) => x.id === id);
    if (!s) continue;
    out.push(`${s.title}:`, ...s.instructions.map((l) => '- ' + l));
  }
  return out.slice(0, 12);
}

export async function askAgent(
  token: string,
  p: { message: string; instruction?: string; history: Msg[]; b: Business; instanceId?: string; instance?: { name: string; niche?: string }; task?: PlayTask; answers: Record<string, string>; plan?: string[]; saved?: string[] },
): Promise<{ reply: string; actions: Omit<ActionCard, 'at' | 'status'>[] }> {
  const res = await fetch('/api/agent', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify({
      message: p.message,
      instanceId: p.instanceId,
      instruction: p.instruction,
      history: p.history.slice(-HISTORY_TURNS).map((m) => ({ role: m.role, text: m.text })),
      business: { name: p.b.name, sells: p.b.whatYouSell, how: p.b.howItMakesMoney, instance: p.instance?.name, niche: p.instance?.niche },
      task: p.task ? { title: p.task.title, focus: p.task.focus, directions: taskDirections(p.b, p.task) } : undefined,
      answers: p.answers,
      plan: p.plan ?? [],
      saved: p.saved ?? [],
    }),
  }).catch(() => null);
  if (!res) throw new AgentError('network');
  const j = (await res.json().catch(() => ({}))) as { reply?: string; error?: string; actions?: unknown };
  if (!res.ok || !j.reply) throw new AgentError(j.error || 'failed');
  return { reply: j.reply, actions: Array.isArray(j.actions) ? j.actions.filter(isCard).slice(0, 3) : [] };
}

const isCard = (x: any): x is Omit<ActionCard, 'at' | 'status'> =>
  !!x && typeof x.id === 'string' && typeof x.label === 'string' && typeof x.summary === 'string' && typeof x.provider === 'string' && typeof x.action === 'string' && !!x.input && typeof x.input === 'object' && typeof x.customerFacing === 'boolean';

export async function call(path: string, method: string, token: string, body?: unknown): Promise<{ ok: boolean; status: number; j: Record<string, any> }> {
  const res = await fetch(path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }).catch(() => null);
  if (!res) return { ok: false, status: 0, j: { error: 'network' } };
  return { ok: res.ok, status: res.status, j: ((await res.json().catch(() => ({}))) as Record<string, any>) ?? {} };
}

/** Approve or cancel an action the agent proposed. The server re-checks everything. */
export async function decideAction(token: string, id: string, op: 'approve' | 'reject') {
  return call(`/api/actions/${encodeURIComponent(id)}/${op}`, 'POST', token);
}

export function plainActionResult(r: { ok: boolean; j: Record<string, any> }, op: 'approve' | 'reject'): { status: ActionCard['status']; outcome: string } {
  if (op === 'reject' && r.ok) return { status: 'rejected', outcome: 'Cancelled. Nothing was done.' };
  if (r.ok && r.j.status === 'executed') return { status: 'executed', outcome: 'Done.' };
  switch (r.j.error) {
    case 'not_pending':
      return { status: r.j.status === 'executed' ? 'executed' : 'cancelled', outcome: 'This was already handled, so nothing more was done.' };
    case 'not_connected':
      return { status: 'failed', outcome: 'The platform is not connected any more. Reconnect it in Settings, then ask the agent again.' };
    case 'user_paused':
      return { status: 'cancelled', outcome: 'Your kill switch is on, so this was cancelled.' };
    case 'paused':
      return { status: 'pending', outcome: 'Actions are paused for everyone right now. Nothing was done; try again later.' };
    case 'connection_rejected':
      return { status: 'failed', outcome: 'The platform refused your saved key. Reconnect it in Settings.' };
    case 'platform_refused':
      return { status: 'failed', outcome: 'The platform refused this request. Nothing was changed. Ask the agent to fix it and try again.' };
    case 'rate_limited':
      return { status: 'failed', outcome: 'The platform asked us to slow down. Try again in a minute.' };
    case 'network':
      return { status: 'pending', outcome: "I couldn't reach the server. Nothing was done. Check your connection and try again." };
    case 'not_available':
      return { status: 'failed', outcome: 'Connections are not available yet.' };
    default:
      return { status: 'failed', outcome: 'It did not go through. Nothing was changed on your side of the app. Try again later.' };
  }
}

export interface ConnectionsInfo {
  enabled: boolean;
  providers: { id: string; name: string }[];
  connections: { provider: string; connected: boolean; created_at?: string }[];
}
export async function getConnections(token: string): Promise<ConnectionsInfo | null> {
  const r = await call('/api/connections', 'GET', token);
  return r.ok ? (r.j as ConnectionsInfo) : null;
}
/** The key goes straight to the server, which checks it, encrypts it and never sends it back. */
export const saveConnection = (token: string, provider: string, key: string) => call('/api/connections', 'POST', token, { provider, key });
export const removeConnection = (token: string, provider: string) => call('/api/connections', 'DELETE', token, { provider });
/** The person's own kill switch on the server: blocks agent calls and approvals, cancels waiting actions. */
export const setServerPause = (token: string, paused: boolean) => call('/api/pause', 'POST', token, { paused });

export interface Prospect {
  name: string;
  website?: string;
  phone?: string;
  address?: string;
  placeId?: string;
  rating?: number;
  reviews?: number;
  hours?: string[];
  fit?: number;
  /** Another operator of the same business is already working this one. */
  taken?: boolean;
  why?: string[];
}
export interface ProspectResult {
  source: string;
  terms: string;
  fitNote?: string;
  reminders: string[];
  prospects: Prospect[];
}
export async function prospectsEnabled(): Promise<boolean> {
  const r = await call('/api/prospects', 'GET', '');
  return r.ok && r.j.enabled === true;
}
export async function searchProspects(token: string, category: string, place: string, bizId?: string): Promise<ProspectResult | { error: string }> {
  const r = await call('/api/prospects', 'POST', token, { category, place, bizId });
  return r.ok && Array.isArray(r.j.prospects) ? (r.j as ProspectResult) : { error: String(r.j.error || 'failed') };
}

/** Deletes the signed-in account and everything saved for it, on the server. */
export const deleteAccount = (token: string) => call('/api/account', 'DELETE', token, { confirm: 'DELETE' });

/** The text-back test: the AI answers a pretend missed caller as the shop's text assistant. Nothing is sent to anyone. */
export async function textbackTest(token: string, shop: import('./shopSetup').ShopSetup, history: { role: 'user' | 'agent'; text: string }[], message: string): Promise<{ reply: string; alert?: { urgent: boolean; summary: string } }> {
  const r = await call('/api/agent', 'POST', token, { mode: 'textback', shop, message, history: history.slice(-HISTORY_TURNS) });
  if (!r.ok || typeof r.j.reply !== 'string') throw new AgentError(r.j.error || 'failed');
  const a = r.j.alert;
  return { reply: r.j.reply, alert: a && typeof a.summary === 'string' ? { urgent: !!a.urgent, summary: a.summary } : undefined };
}

/** Cold email drafts for one shop: a subject and three emails. Nothing is sent. */
export async function draftOutreach(token: string, prospect: { name: string; trade: string; area: string; website: string; notes: string[] }, sender: import('./outreach').Sender, bizId?: string): Promise<{ subject: string; emails: string[] }> {
  const r = await call('/api/agent', 'POST', token, { mode: 'outreach', message: 'Write the emails.', prospect, sender: { name: sender.name, company: sender.company, booking: sender.booking }, bizId });
  if (!r.ok || typeof r.j.subject !== 'string' || !Array.isArray(r.j.emails)) throw new AgentError(r.j.error || 'failed');
  return { subject: r.j.subject, emails: r.j.emails.map(String) };
}

export interface OutreachStatus {
  sending: boolean;
  reason?: string;
  dailyMax?: number;
  unsubscribed: string[];
}
export async function outreachStatus(token: string): Promise<OutreachStatus | { error: string }> {
  const r = await call('/api/leads?op=outreach-status', 'GET', token);
  return r.ok ? { sending: r.j.sending === true, reason: r.j.reason, dailyMax: r.j.dailyMax, unsubscribed: Array.isArray(r.j.unsubscribed) ? r.j.unsubscribed : [] } : { error: String(r.j.error || 'failed') };
}
/** Sends one reviewed email. The server checks sign-in, order, timing, unsubscribes and the daily limit again. */
export async function sendOutreach(token: string, input: { to: string; subject: string; body: string; step: number; sender: import('./outreach').Sender }): Promise<{ ok: true; sentAt: string } | { ok: false; error: string; dueAt?: string }> {
  const r = await call('/api/leads?op=outreach-send', 'POST', token, input);
  return r.ok && typeof r.j.sentAt === 'string' ? { ok: true, sentAt: r.j.sentAt } : { ok: false, error: String(r.j.error || 'failed'), dueAt: typeof r.j.dueAt === 'string' ? r.j.dueAt : undefined };
}

export interface BillingInfo {
  enabled: boolean;
  /** True when each business is billed on its own. */
  perBusiness?: boolean;
  /** Business copies paid for, in all. */
  owned?: number;
  /** Paid copies of each business. */
  ownedByBusiness?: Record<string, number>;
  /** Businesses that can be bought now. */
  buyable?: string[];
  plans?: string[];
  plan?: string;
  status?: string;
  subscribed?: boolean;
}
export async function getBilling(token: string): Promise<BillingInfo | { error: string }> {
  const r = await call('/api/account?op=billing', 'GET', token);
  return r.ok ? (r.j as BillingInfo) : { error: String(r.j.error || 'failed') };
}
/** Opens Stripe's own page. Card details are typed only there, never in $TRAT. */
export async function billingPage(token: string, op: 'checkout' | 'portal', plan?: string): Promise<{ url: string } | { error: string }> {
  const r = await call('/api/account?op=' + op, 'POST', token, plan ? { plan } : {});
  return r.ok && typeof r.j.url === 'string' ? { url: r.j.url } : { error: String(r.j.error || 'failed') };
}

/** One more business copy (or one fewer). With no subscription yet, the answer is a Stripe Checkout page. */
export async function changeBusinesses(token: string, op: 'buy' | 'release', bizId: string): Promise<{ url: string } | { ok: true; quantity: number } | { error: string }> {
  const r = await call('/api/account?op=' + op, 'POST', token, { bizId });
  if (r.ok && typeof r.j.url === 'string') return { url: r.j.url };
  if (r.ok && typeof r.j.quantity === 'number') return { ok: true, quantity: r.j.quantity };
  return { error: String(r.j.error || 'failed') };
}
