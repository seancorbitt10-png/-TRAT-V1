// MailerLite adapter, against the official API (https://developers.mailerlite.com, base https://connect.mailerlite.com/api).
// Every action here is proposed by the agent and runs only after the person approves it on an approval card.
// Tests use a fake fetch; nothing here is called without a key the person saved through the Settings form.
// Erasable TypeScript only.
import type { Fetch } from '../provider.ts';
import { EMAIL_RE, isObj, onlyKeys, str, type ActionDef, type ProviderAdapter, type RunResult } from './types.ts';

export const MAILERLITE_BASE = 'https://connect.mailerlite.com/api';
const ID_RE = /^\d{1,30}$/;
const id = (x: unknown) => (typeof x === 'string' && ID_RE.test(x) ? x : typeof x === 'number' && Number.isInteger(x) && x > 0 ? String(x) : null);
export const MAX_IMPORT = 200;
const MAX_HTML = 100_000;

const actions: Record<string, ActionDef> = {
  list_groups: {
    label: 'List your MailerLite groups',
    customerFacing: false,
    check: (i) => (isObj(i) && Object.keys(i).length === 0 ? {} : 'list_groups takes no input'),
    describe: () => 'Read the names of your MailerLite groups. Nothing is changed.',
  },
  create_group: {
    label: 'Create a MailerLite group',
    customerFacing: false,
    check: (i) => {
      if (!isObj(i) || !onlyKeys(i, ['name'])) return 'bad input';
      const name = str(i.name, 255);
      return name ? { name } : 'name is required (255 characters at most)';
    },
    describe: (i) => `Create a group named "${i.name}". No one is emailed.`,
  },
  import_subscribers: {
    label: 'Add contacts to a group',
    customerFacing: true,
    check: (i) => {
      if (!isObj(i) || !onlyKeys(i, ['group_id', 'subscribers'])) return 'bad input';
      const g = id(i.group_id);
      if (!g) return 'group_id must be a MailerLite group id';
      if (!Array.isArray(i.subscribers) || i.subscribers.length === 0 || i.subscribers.length > MAX_IMPORT) return `1 to ${MAX_IMPORT} subscribers`;
      const subs: { email: string; name?: string }[] = [];
      const seen = new Set<string>();
      for (const s of i.subscribers) {
        if (!isObj(s) || !onlyKeys(s, ['email', 'name'])) return 'each subscriber is {email, name?}';
        const email = str(s.email, 254);
        if (!email || !EMAIL_RE.test(email)) return 'invalid email';
        if (seen.has(email.toLowerCase())) continue;
        seen.add(email.toLowerCase());
        const name = s.name === undefined ? undefined : str(s.name, 120);
        if (s.name !== undefined && !name) return 'invalid name';
        subs.push(name ? { email, name } : { email });
      }
      return { group_id: g, subscribers: subs };
    },
    describe: (i) => `Add ${(i.subscribers as unknown[]).length} contact(s) to group ${i.group_id}. Only add people who agreed to get your emails.`,
  },
  create_campaign_draft: {
    label: 'Create a campaign draft',
    customerFacing: false,
    check: (i) => {
      if (!isObj(i) || !onlyKeys(i, ['name', 'subject', 'from_name', 'from', 'content', 'group_ids'])) return 'bad input';
      const name = str(i.name, 255), subject = str(i.subject, 255), fromName = str(i.from_name, 100), from = str(i.from, 254), content = str(i.content, MAX_HTML);
      if (!name || !subject || !fromName || !content) return 'name, subject, from_name and content are required';
      if (!from || !EMAIL_RE.test(from)) return 'from must be an email address verified in MailerLite';
      if (!Array.isArray(i.group_ids) || i.group_ids.length === 0 || i.group_ids.length > 10) return '1 to 10 group_ids';
      const groups = i.group_ids.map(id);
      if (groups.some((x) => !x)) return 'group_ids must be MailerLite group ids';
      return { name, subject, from_name: fromName, from, content, group_ids: groups };
    },
    describe: (i) => `Create a draft campaign "${i.name}" with the subject "${i.subject}" for ${(i.group_ids as unknown[]).length} group(s). It is NOT sent.`,
  },
  send_campaign: {
    label: 'Send or schedule a campaign',
    customerFacing: true,
    check: (i) => {
      if (!isObj(i) || !onlyKeys(i, ['campaign_id', 'delivery', 'date', 'hours', 'minutes'])) return 'bad input';
      const c = id(i.campaign_id);
      if (!c) return 'campaign_id must be a MailerLite campaign id';
      if (i.delivery === 'instant') return i.date || i.hours || i.minutes ? 'instant takes no time' : { campaign_id: c, delivery: 'instant' };
      if (i.delivery !== 'scheduled') return 'delivery is instant or scheduled';
      const date = typeof i.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(i.date) ? i.date : null;
      const hours = typeof i.hours === 'string' && /^([01]\d|2[0-3])$/.test(i.hours) ? i.hours : null;
      const minutes = typeof i.minutes === 'string' && /^[0-5]\d$/.test(i.minutes) ? i.minutes : null;
      return date && hours && minutes ? { campaign_id: c, delivery: 'scheduled', date, hours, minutes } : 'scheduled needs date YYYY-MM-DD, hours HH, minutes MM';
    },
    describe: (i) => (i.delivery === 'instant' ? `Send campaign ${i.campaign_id} to its groups now. This emails real people and cannot be undone.` : `Schedule campaign ${i.campaign_id} for ${i.date} at ${i.hours}:${i.minutes} (account time zone). This will email real people.`),
  },
  campaign_stats: {
    label: 'Read campaign results',
    customerFacing: false,
    check: (i) => {
      if (!isObj(i) || !onlyKeys(i, ['campaign_id'])) return 'bad input';
      const c = id(i.campaign_id);
      return c ? { campaign_id: c } : 'campaign_id must be a MailerLite campaign id';
    },
    describe: (i) => `Read the results of campaign ${i.campaign_id}. Nothing is changed.`,
  },
};

const headers = (secret: string) => ({ authorization: 'Bearer ' + secret, accept: 'application/json', 'content-type': 'application/json' });

async function call(doFetch: Fetch, secret: string, method: string, path: string, body?: unknown): Promise<{ ok: boolean; status: number; json: any }> {
  const r = await doFetch(MAILERLITE_BASE + path, { method, headers: headers(secret), body: (body === undefined ? undefined : JSON.stringify(body)) as never, signal: AbortSignal.timeout(15_000) });
  let json: any = null;
  try {
    json = await r.json();
  } catch {
    json = null;
  }
  return { ok: r.ok, status: r.status, json };
}

/** Keeps only a few known fields from MailerLite's answer, so nothing unexpected is passed to the browser. */
const pickCampaign = (c: any) => ({ id: String(c?.id ?? ''), name: String(c?.name ?? '').slice(0, 255), status: String(c?.status ?? '').slice(0, 40) });

async function run(action: string, i: Record<string, unknown>, secret: string, doFetch: Fetch): Promise<RunResult> {
  const fail = (status: number): RunResult => ({ ok: false, error: status === 401 || status === 403 ? 'connection_rejected' : status === 429 ? 'rate_limited' : status === 422 ? 'platform_refused' : 'platform_error' });
  try {
    switch (action) {
      case 'list_groups': {
        const r = await call(doFetch, secret, 'GET', '/groups?limit=100');
        if (!r.ok) return fail(r.status);
        const groups = Array.isArray(r.json?.data) ? r.json.data.slice(0, 100).map((g: any) => ({ id: String(g?.id ?? ''), name: String(g?.name ?? '').slice(0, 255), active: Number(g?.active_count ?? 0) || 0 })) : [];
        return { ok: true, result: { groups } };
      }
      case 'create_group': {
        const r = await call(doFetch, secret, 'POST', '/groups', { name: i.name });
        return r.ok ? { ok: true, result: { group: { id: String(r.json?.data?.id ?? ''), name: String(r.json?.data?.name ?? i.name) } } } : fail(r.status);
      }
      case 'import_subscribers': {
        // No automations are triggered by an import the agent proposed.
        const r = await call(doFetch, secret, 'POST', `/groups/${i.group_id}/import-subscribers`, { subscribers: i.subscribers, trigger_automations: false });
        return r.ok ? { ok: true, result: { imported: (i.subscribers as unknown[]).length } } : fail(r.status);
      }
      case 'create_campaign_draft': {
        const r = await call(doFetch, secret, 'POST', '/campaigns', {
          name: i.name,
          type: 'regular',
          emails: [{ subject: i.subject, from_name: i.from_name, from: i.from, content: i.content }],
          groups: i.group_ids,
        });
        return r.ok ? { ok: true, result: { campaign: pickCampaign(r.json?.data) } } : fail(r.status);
      }
      case 'send_campaign': {
        const body = i.delivery === 'instant' ? { delivery: 'instant' } : { delivery: 'scheduled', schedule: { date: i.date, hours: i.hours, minutes: i.minutes } };
        const r = await call(doFetch, secret, 'POST', `/campaigns/${i.campaign_id}/schedule`, body);
        return r.ok ? { ok: true, result: { campaign: pickCampaign(r.json?.data) } } : fail(r.status);
      }
      case 'campaign_stats': {
        const r = await call(doFetch, secret, 'GET', `/campaigns/${i.campaign_id}`);
        if (!r.ok) return fail(r.status);
        const s = r.json?.data?.stats ?? {};
        const num = (x: unknown) => (typeof x === 'number' ? x : Number((x as any)?.float ?? (x as any)?.value ?? 0) || 0);
        return { ok: true, result: { campaign: pickCampaign(r.json?.data), stats: { sent: num(s.sent), opens: num(s.opens_count), clicks: num(s.clicks_count), unsubscribes: num(s.unsubscribes_count) } } };
      }
      default:
        return { ok: false, error: 'unknown_action' };
    }
  } catch {
    return { ok: false, error: 'platform_unreachable' };
  }
}

export const mailerlite: ProviderAdapter = {
  id: 'mailerlite',
  name: 'MailerLite',
  actions,
  // Read-only check: list one group. A 401 means the key is wrong.
  verify: async (secret, doFetch) => {
    if (!/^[\x21-\x7e]{20,2000}$/.test(secret)) return 'invalid';
    try {
      const r = await call(doFetch, secret, 'GET', '/groups?limit=1');
      return r.ok ? 'ok' : r.status === 401 || r.status === 403 ? 'invalid' : 'unreachable';
    } catch {
      return 'unreachable';
    }
  },
  run,
};

