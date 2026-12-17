// The live phone lines for missed-call recovery, on Twilio. A shop forwards unanswered calls to its line; the caller
// hears a short message and gets a text; the AI answers their texts from the shop's setup and alerts the owner.
// Everything here is off until RECOVERY_LINES_ENABLED=1, the Twilio keys and the Supabase service key are set, and
// every request must carry Twilio's signature. Erasable TypeScript only (node tests import it directly).
import { callProvider, type Env, type Fetch } from './provider.ts';
import { serviceConfig, type UsageEnv } from './usage.ts';
import { defaultGreeting, HELP_REPLY, keyword, parseShop, RECOVERY_PROMPT, shopContext, splitAlert, type ShopSetup } from './recovery.ts';
import { looksLikeSecret } from '../src/lib/secrets.ts';
import { authConfig, verifyUser, type AuthEnv } from './auth.ts';

export type LineEnv = Env & UsageEnv & AuthEnv & {
  RECOVERY_LINES_ENABLED?: string;
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  /** Optional: the public address Twilio calls, for example https://hellostrat.com. Used to check signatures. */
  RECOVERY_WEBHOOK_BASE?: string;
  /** Optional: an https link to a short recorded message played to missed callers. Without it a short spoken line is used. */
  RECOVERY_VOICE_NOTE_URL?: string;
};

export const LIM = { callerRepliesPerDay: 15, lineRepliesPerDay: 300, greetEveryMs: 10 * 60 * 1000, history: 10 };

export interface Line {
  id: string;
  user_id: string;
  number: string;
  shop: ShopSetup;
  alert_phone: string;
  enabled: boolean;
}
export interface LineStore {
  line(number: string): Promise<Line | null>;
  optedOut(lineId: string, caller: string): Promise<boolean>;
  setOptOut(lineId: string, caller: string, out: boolean): Promise<void>;
  log(lineId: string, caller: string, dir: 'in' | 'out' | 'alert', body: string): Promise<void>;
  /** Oldest first. */
  history(lineId: string, caller: string, limit: number): Promise<{ dir: 'in' | 'out'; body: string; at: string }[]>;
  /** AI replies sent today: to this caller, and on the whole line. */
  sentToday(lineId: string, caller: string, now: number): Promise<{ caller: number; line: number }>;
}

export const linesEnabled = (env: LineEnv) => env.RECOVERY_LINES_ENABLED === '1' && !!env.TWILIO_ACCOUNT_SID && !!env.TWILIO_AUTH_TOKEN && !!serviceConfig(env);

const E164 = /^\+[1-9]\d{7,14}$/;

/** Twilio's request signature: HMAC-SHA1 over the full URL plus every POST field sorted by name, base64. */
export async function twilioSignature(authToken: string, url: string, params: Record<string, string>): Promise<string> {
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join('');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(authToken), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)));
  let s = '';
  for (const b of sig) s += String.fromCharCode(b);
  return btoa(s);
}
export async function validSignature(authToken: string, url: string, params: Record<string, string>, signature: string): Promise<boolean> {
  if (!signature || signature.length > 200) return false;
  const want = await twilioSignature(authToken, url, params);
  if (want.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

export const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const twiml = (inner = '') => `<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`;
export interface TwimlResult {
  status: number;
  twiml: string;
}

/** Sends one text through Twilio. Never throws. */
export async function sendText(env: LineEnv, doFetch: Fetch, from: string, to: string, body: string): Promise<boolean> {
  if (!E164.test(to) || !E164.test(from)) return false;
  try {
    const r = await doFetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(env.TWILIO_ACCOUNT_SID!)}/Messages.json`, {
      method: 'POST',
      headers: { authorization: 'Basic ' + btoa(env.TWILIO_ACCOUNT_SID + ':' + env.TWILIO_AUTH_TOKEN), 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: to, From: from, Body: body.slice(0, 640) }).toString(),
    });
    return r.ok;
  } catch {
    return false;
  }
}

export interface WebhookReq {
  /** The full URL Twilio requested. */
  url: string;
  params: Record<string, string>;
  signature: string;
  now?: number;
}

async function gate(req: WebhookReq, env: LineEnv): Promise<TwimlResult | null> {
  if (!linesEnabled(env)) return { status: 404, twiml: twiml() };
  const u = new URL(req.url);
  const url = env.RECOVERY_WEBHOOK_BASE ? env.RECOVERY_WEBHOOK_BASE.replace(/\/+$/, '') + u.pathname + u.search : req.url;
  if (!(await validSignature(env.TWILIO_AUTH_TOKEN!, url, req.params, req.signature))) return { status: 403, twiml: twiml() };
  return null;
}

/** A call the shop missed (forwarded on busy or no answer). The caller hears a short message, then gets the shop's first text. */
export async function handleVoice(req: WebhookReq, env: LineEnv, doFetch: Fetch, store: LineStore): Promise<TwimlResult> {
  const stop = await gate(req, env);
  if (stop) return stop;
  const line = await store.line(req.params.To ?? '').catch(() => null);
  const caller = req.params.From ?? '';
  const note = env.RECOVERY_VOICE_NOTE_URL && /^https:\/\//.test(env.RECOVERY_VOICE_NOTE_URL) ? `<Play>${xml(env.RECOVERY_VOICE_NOTE_URL)}</Play>` : null;
  if (!line || !line.enabled) return { status: 200, twiml: twiml('<Say>Sorry, this number is not taking calls right now.</Say><Hangup/>') };
  const spoken = note ?? `<Say>Sorry we missed your call to ${xml(line.shop.name)}. We will text you at this number in a moment.</Say>`;
  if (E164.test(caller) && caller !== line.number && !(await store.optedOut(line.id, caller).catch(() => true))) {
    const now = req.now ?? Date.now();
    const last = (await store.history(line.id, caller, 1).catch(() => [])).at(-1);
    // One greeting per caller every few minutes, so a caller who redials does not get a stack of texts.
    if (!last || last.dir !== 'out' || now - Date.parse(last.at) > LIM.greetEveryMs) {
      const text = line.shop.greeting || defaultGreeting(line.shop.name);
      if (await sendText(env, doFetch, line.number, caller, text)) await store.log(line.id, caller, 'out', text).catch(() => {});
    }
  }
  return { status: 200, twiml: twiml(spoken + '<Hangup/>') };
}

/** A text from a caller. Carrier keywords first, then limits, then one short AI reply from the shop's setup. */
export async function handleSms(req: WebhookReq, env: LineEnv, doFetch: Fetch, store: LineStore): Promise<TwimlResult> {
  const stop = await gate(req, env);
  if (stop) return stop;
  const line = await store.line(req.params.To ?? '').catch(() => null);
  const caller = req.params.From ?? '';
  const body = (req.params.Body ?? '').slice(0, 1500);
  if (!line || !line.enabled || !E164.test(caller)) return { status: 200, twiml: twiml() };
  await store.log(line.id, caller, 'in', body).catch(() => {});
  const kw = keyword(body);
  // STOP ends every text at once. The carrier sends its own confirmation, so nothing more is said here.
  if (kw === 'stop') {
    await store.setOptOut(line.id, caller, true).catch(() => {});
    return { status: 200, twiml: twiml() };
  }
  if (kw === 'start') {
    await store.setOptOut(line.id, caller, false).catch(() => {});
    return reply(store, line, caller, `${line.shop.name}: you're opted back in. Reply STOP to opt out.`);
  }
  if (kw === 'help') return reply(store, line, caller, HELP_REPLY(line.shop.name));
  if (await store.optedOut(line.id, caller).catch(() => true)) return { status: 200, twiml: twiml() };
  if (looksLikeSecret(body)) return reply(store, line, caller, 'Please don\'t send card numbers, passwords or ID numbers by text. Someone from the shop will follow up.');
  const sent = await store.sentToday(line.id, caller, req.now ?? Date.now()).catch(() => null);
  // Limits fail closed: if they cannot be read, the AI is not called.
  if (!sent || sent.caller >= LIM.callerRepliesPerDay || sent.line >= LIM.lineRepliesPerDay) return { status: 200, twiml: twiml() };

  const past = await store.history(line.id, caller, LIM.history + 1).catch(() => []);
  // The newest "in" message is normally the one just logged; it goes last as the current turn instead.
  const tail = past.at(-1);
  const prior = tail && tail.dir === 'in' && tail.body === body ? past.slice(0, -1) : past.slice(-LIM.history);
  const turns = [...prior.map((m) => ({ role: m.dir === 'in' ? ('user' as const) : ('assistant' as const), content: m.body.replace(/<<<|>>>/g, '') })), { role: 'user' as const, content: body.replace(/<<<|>>>/g, '') }];
  while (turns.length > 1 && turns[0].role === 'assistant') turns.shift();
  let text = '';
  let alert: ReturnType<typeof splitAlert>['alert'];
  try {
    // Twilio waits about 15 seconds for an answer, so the AI gets 11.
    const out = await callProvider({ ...env, AGENT_TIMEOUT_MS: '11000' }, RECOVERY_PROMPT + '\n\n--- Shop details ---\n' + shopContext(line.shop), turns, doFetch, 300);
    ({ text, alert } = splitAlert(out.text));
  } catch {
    text = '';
  }
  if (!text) {
    text = `Thanks! Someone from ${line.shop.name} will get back to you soon.`;
    alert = alert ?? { urgent: false, summary: 'A caller texted and the assistant could not answer. Please follow up.' };
  }
  if (alert && E164.test(line.alert_phone)) {
    const a = `${alert.urgent ? 'URGENT ' : ''}$TRAT lead for ${line.shop.name}: ${alert.summary} Caller: ${caller}`;
    if (await sendText(env, doFetch, line.number, line.alert_phone, a)) await store.log(line.id, caller, 'alert', a).catch(() => {});
  }
  return reply(store, line, caller, text);
}

async function reply(store: LineStore, line: Line, caller: string, text: string): Promise<TwimlResult> {
  await store.log(line.id, caller, 'out', text).catch(() => {});
  return { status: 200, twiml: twiml(`<Message>${xml(text)}</Message>`) };
}

/** The lines, opt-outs and message log in Supabase, read and written only with the server's own key. */
export function supabaseLineStore(env: LineEnv, doFetch: Fetch): LineStore {
  const svc = serviceConfig(env)!;
  const h = { apikey: svc.key, authorization: 'Bearer ' + svc.key, 'content-type': 'application/json' };
  const get = async (path: string) => {
    const r = await doFetch(svc.url + '/rest/v1/' + path, { method: 'GET', headers: h, body: undefined as never });
    if (!r.ok) throw new Error('read');
    return (await r.json()) as any[];
  };
  const send = async (path: string, method: string, body: unknown, prefer = 'return=minimal') => {
    const r = await doFetch(svc.url + '/rest/v1/' + path, { method, headers: { ...h, prefer }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('write');
  };
  const q = encodeURIComponent;
  return {
    async line(number) {
      if (!E164.test(number)) return null;
      const rows = await get(`recovery_lines?select=id,user_id,number,shop,alert_phone,enabled&number=eq.${q(number)}&limit=1`);
      const r = rows[0];
      return r ? { id: r.id, user_id: r.user_id, number: r.number, shop: parseShop(r.shop).shop, alert_phone: r.alert_phone ?? '', enabled: !!r.enabled } : null;
    },
    async optedOut(lineId, caller) {
      return (await get(`recovery_optouts?select=caller&line_id=eq.${q(lineId)}&caller=eq.${q(caller)}&limit=1`)).length > 0;
    },
    async setOptOut(lineId, caller, out) {
      if (out) await send('recovery_optouts?on_conflict=line_id,caller', 'POST', { line_id: lineId, caller }, 'resolution=ignore-duplicates,return=minimal');
      else {
        const r = await doFetch(svc.url + `/rest/v1/recovery_optouts?line_id=eq.${q(lineId)}&caller=eq.${q(caller)}`, { method: 'DELETE', headers: h, body: undefined as never });
        if (!r.ok) throw new Error('write');
      }
    },
    async log(lineId, caller, dir, body) {
      await send('recovery_messages', 'POST', { line_id: lineId, caller, dir, body: body.slice(0, 1500) });
    },
    async history(lineId, caller, limit) {
      const rows = await get(`recovery_messages?select=dir,body,created_at&line_id=eq.${q(lineId)}&caller=eq.${q(caller)}&dir=in.(in,out)&order=created_at.desc&limit=${limit}`);
      return rows.reverse().map((r) => ({ dir: r.dir, body: r.body, at: r.created_at }));
    },
    async sentToday(lineId, caller, now) {
      const since = q(new Date(now).toISOString().slice(0, 10) + 'T00:00:00Z');
      const mine = await get(`recovery_messages?select=id&line_id=eq.${q(lineId)}&caller=eq.${q(caller)}&dir=eq.out&created_at=gte.${since}&limit=${LIM.callerRepliesPerDay + 1}`);
      const all = await get(`recovery_messages?select=id&line_id=eq.${q(lineId)}&dir=eq.out&created_at=gte.${since}&limit=${LIM.lineRepliesPerDay + 1}`);
      return { caller: mine.length, line: all.length };
    },
  };
}

/**
 * GET /api/lines: the signed-in operator's lines. POST /api/lines: save one line's shop setup and alert phone.
 * Lines are created by $TRAT (a number bought in Twilio and assigned to an operator), never from here.
 * Row-level security and column grants in the database enforce the same limits.
 */
export async function handleMyLines(req: { method: string; token?: string; body?: unknown }, env: LineEnv, doFetch: Fetch): Promise<{ status: number; body: Record<string, unknown> }> {
  const cfg = authConfig(env);
  if (!cfg) return { status: 503, body: { error: 'not_configured' } };
  const u = await verifyUser(env, req.token ?? '', doFetch);
  if (!u) return { status: 401, body: { error: 'sign_in_required' } };
  const h = { apikey: cfg.anon, authorization: 'Bearer ' + req.token, 'content-type': 'application/json' };
  const base = cfg.url + '/rest/v1/recovery_lines';
  try {
    if (req.method === 'GET') {
      const r = await doFetch(base + '?select=id,number,shop,alert_phone,enabled&user_id=eq.' + encodeURIComponent(u.id) + '&limit=50', { method: 'GET', headers: h, body: undefined as never });
      if (!r.ok) return { status: 502, body: { error: 'read_failed' } };
      const rows = (await r.json()) as any[];
      return { status: 200, body: { enabled: linesEnabled(env), lines: (Array.isArray(rows) ? rows : []).map((x) => ({ id: x.id, number: x.number, enabled: !!x.enabled, alert_phone: x.alert_phone ?? '', shop: parseShop(x.shop).shop })) } };
    }
    if (req.method === 'POST') {
      const b = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      if (typeof b.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(b.id)) return { status: 400, body: { error: 'bad_request' } };
      const { shop, missing } = parseShop(b.shop);
      if (missing.length) return { status: 400, body: { error: 'setup_incomplete', missing } };
      const alert = typeof b.alert_phone === 'string' ? b.alert_phone.replace(/[^\d+]/g, '') : '';
      if (!E164.test(alert)) return { status: 400, body: { error: 'bad_alert_phone' } };
      const r = await doFetch(base + '?id=eq.' + encodeURIComponent(b.id) + '&user_id=eq.' + encodeURIComponent(u.id), { method: 'PATCH', headers: { ...h, prefer: 'return=representation' }, body: JSON.stringify({ shop, alert_phone: alert }) });
      if (!r.ok) return { status: 502, body: { error: 'save_failed' } };
      const rows = (await r.json()) as unknown[];
      return Array.isArray(rows) && rows.length ? { status: 200, body: { ok: true } } : { status: 404, body: { error: 'not_found' } };
    }
  } catch {
    return { status: 502, body: { error: 'read_failed' } };
  }
  return { status: 405, body: { error: 'method_not_allowed' } };
}
