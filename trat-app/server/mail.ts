// Service email through Resend: replies to people who contacted a client, owner alerts, and notices to $TRAT users.
// Never cold email; that goes through dedicated inboxes (server/cold.ts). Off until DESK_SENDING=1, a Resend key and
// a verified domain are set. Erasable TypeScript only.
import type { Fetch } from './provider.ts';
import { bearer, serviceConfig } from './usage.ts';
import { siteBase, type DeskEnv } from './env.ts';

export type Mailer = (m: { from: string; to: string; replyTo?: string; subject: string; text: string; unsub?: string; idem: string }) => Promise<boolean>;
export const resendMailer = (env: DeskEnv, doFetch: Fetch): Mailer => async (m) => {
  try {
    const r = await doFetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json', 'idempotency-key': m.idem },
      body: JSON.stringify({ from: m.from, to: [m.to], ...(m.replyTo ? { reply_to: m.replyTo } : {}), subject: m.subject, text: m.text, ...(m.unsub ? { headers: { 'List-Unsubscribe': `<${m.unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } } : {}) }),
    });
    return r.ok;
  } catch {
    return false;
  }
};
export const deskDomain = (env: DeskEnv) => (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(env.DESK_DOMAIN || '') ? env.DESK_DOMAIN!.toLowerCase() : '');
export const deskSending = (env: DeskEnv) => env.DESK_SENDING === '1' && !!env.RESEND_API_KEY && !!deskDomain(env) && !!serviceConfig(env);
export const leadAddress = (env: DeskEnv, token: string) => (deskDomain(env) ? `lead-${token}@${deskDomain(env)}` : '');
export const replyAddress = (env: DeskEnv, userId: string) => (deskDomain(env) ? `reply-${userId.replace(/-/g, '')}@${deskDomain(env)}` : '');
export const displayName = (s: string) => s.replace(/["<>\\\r\n]/g, '').slice(0, 60) || 'Desk';

/** The sign-in email of a user, read with the server's own key. */
export async function userEmail(env: DeskEnv, doFetch: Fetch, userId: string): Promise<{ email: string; confirmed: boolean } | null> {
  const s = serviceConfig(env);
  if (!s) return null;
  try {
    const r = await doFetch(`${s.url}/auth/v1/admin/users/${encodeURIComponent(userId)}`, { method: 'GET', headers: { apikey: s.key, ...bearer(s.key) }, body: undefined as never });
    if (!r.ok) return null;
    const j = (await r.json()) as { email?: string; email_confirmed_at?: string | null };
    return typeof j?.email === 'string' && j.email ? { email: j.email.toLowerCase(), confirmed: !!j.email_confirmed_at } : null;
  } catch {
    return null;
  }
}
/** A short notice to a $TRAT user about their own business. Does nothing while service email is off. */
export async function notifyUser(env: DeskEnv, doFetch: Fetch, mail: Mailer, userId: string, m: { subject: string; text: string; path: string; idem: string }): Promise<boolean> {
  if (!deskSending(env)) return false;
  const u = await userEmail(env, doFetch, userId);
  if (!u?.confirmed) return false;
  return mail({ from: `$TRAT <notify@${deskDomain(env)}>`, to: u.email, subject: m.subject, text: `${m.text}\n\nOpen it in $TRAT: ${siteBase(env)}/#${m.path}\n\nYou get this because you run this business on $TRAT.`, idem: m.idem });
}
