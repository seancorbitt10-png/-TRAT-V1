// Every setting the desk, cold email, payments and leads read, in one type. Erasable TypeScript only.
import type { AuthEnv } from './auth.ts';
import type { UsageEnv } from './usage.ts';
import type { BillingEnv } from './billing.ts';
import type { OutreachEnv } from './outreach.ts';
import type { Env as AiEnv } from './provider.ts';

export type DeskEnv = AuthEnv & UsageEnv & BillingEnv & OutreachEnv & AiEnv & {
  /** Set to 1 to let the desk send email to clients' leads, and service email to users. Anything else keeps it off. */
  DESK_SENDING?: string;
  RESEND_API_KEY?: string;
  /** The domain verified in Resend for sending AND receiving desk mail, e.g. "desk.hellostrat.com". */
  DESK_DOMAIN?: string;
  /** The signing secret of the Resend webhook for received email (starts with whsec_). */
  RESEND_WEBHOOK_SECRET?: string;
  /** Vercel sends it with the scheduled call. Without it the scheduled run refuses to start. */
  CRON_SECRET?: string;
  /** The signing secret of the second Stripe webhook, the one for connected accounts (starts with whsec_). */
  STRIPE_CONNECT_WEBHOOK_SECRET?: string;
  /** Set to 1 once ads for shop owners are running, to pass enquiries on and bill users for the paid ones. */
  LEADS_ENGINE?: string;
  /** What one enquiry from an ad costs, in dollars. Users pay exactly this. */
  LEAD_PRICE_USD?: string;
  /** Set to 1 only after a lawyer has reviewed the med spa business. */
  MED_SPA_REVIEWED?: string;
  /** Comma-separated sign-in emails that can open the Admin page. */
  ADMIN_EMAILS?: string;
  AGENT_PAUSED?: string;
};
export const siteBase = (env: { PUBLIC_URL?: string }) => (env.PUBLIC_URL || 'https://hellostrat.com').replace(/\/+$/, '');
export const isAdmin = (env: DeskEnv, u: { email?: string; confirmed?: boolean }) => !!u.confirmed && !!u.email && (env.ADMIN_EMAILS || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean).includes(u.email.toLowerCase());
/** A business that waits for a lawyer cannot email companies, take clients live or be paid for. */
export const heldForLawyer = (env: DeskEnv, bizId: string) => bizId === 'med-spa-replies' && env.MED_SPA_REVIEWED !== '1';
