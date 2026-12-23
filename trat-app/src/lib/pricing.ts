import type { PlanId } from '../types';

/**
 * PROPOSED PRICES (Dec 1, 2026). Plan prices are not final. These exist so every business can show how many
 * paying customers it takes to cover a plan fee. Replace with real prices before launch.
 * Rule from the plan: price = worst-case cost to run a user / 0.4 (60% margin floor).
 */
export const PRICES_ARE_PLACEHOLDERS = true;
export const PLAN_FEE: Record<PlanId, number> = { free: 0, go: 19, plus: 49, pro: 99 };
/** Share of verified monthly revenue above SHARE_STARTS_ABOVE. Proposed, not final. */
export const PLAN_SHARE: Record<PlanId, number> = { free: 0, go: 0.08, plus: 0.05, pro: 0.03 };
export const SHARE_STARTS_ABOVE = 200;

/**
 * Refund policy (draft, needs the lawyer). Cost-based: you get back your fee minus what running your
 * business actually cost, and only until the business is live and has made its first sale.
 */
export const REFUND = {
  windowDays: 14,
  endsAtMilestone: 'first-sale',
  rule: 'Refund = plan fee paid, minus the running costs already spent for you.',
  limits: ['Available until your business is live and has made its first sale, or 14 days after you start paying, whichever comes first.', 'One refund per person and payment method.', 'Cancelling stops the businesses $TRAT runs for you.'],
};

/**
 * AI calls per day each plan allows, enforced on the server (server/usage.ts). ASSUMPTIONS, not measurements.
 * Starting values from the 60% margin rule at a worst-case call of about $0.022 (6 history turns, 1,000 output
 * tokens, gpt-6.2-sol at $2 / $10 per 1M tokens). See docs/cost-model.md for the math.
 * Recompute these from the real usage logs (docs/usage-logs.md) once there are a few weeks of them.
 */
export const PLAN_DAILY_CALLS: Record<PlanId, number> = { free: 10, go: 12, plus: 30, pro: 60 };
/** Assumed worst-case cost of one AI call in US dollars, without the empty-reply retry. Update from real logs. */
export const WORST_CALL_USD = 0.022;
/** Margin floor from the plan: price = worst-case monthly cost / (1 - MARGIN_FLOOR). */
export const MARGIN_FLOOR = 0.6;

// ===========================================================================================
// Price per business (Dec 23, 2026). Browsing is free. Each business an operator owns is billed monthly, and an
// operator can own as many as they like, including several copies of the same one. The rule: the fee must cover
// the worst case of what one business can cost $TRAT, so every copy has hard caps (BUSINESS_CAPS) and the server
// enforces them. Three options are written up in docs/pricing-per-business.md. The fee below is option A and is
// a PLACEHOLDER until Sean picks; Stripe charges whatever price is set there.
// ===========================================================================================
export const BUSINESS_FEE_IS_PLACEHOLDER = true;
/** Monthly fee per business copy, in US dollars (option A). */
export const BUSINESS_FEE = 39;

/** Hard limits per business copy. Every one is checked on the server before the cost happens. */
export const BUSINESS_CAPS = {
  /** Agent chat and drafting calls per day, per copy owned. */
  agentCallsPerDay: 8,
  /** AI-written desk messages per month, per copy: lead replies, follow-ups and reply sorting. */
  deskAiPerMonth: 400,
  /** Cold emails per day, per copy. */
  coldEmailsPerDay: 30,
  /** Google Maps searches per month, per copy. */
  searchesPerMonth: 60,
  /** Clients one copy can serve at once. */
  clients: 5,
};

/** Unit costs, worst case, from the providers' price pages (checked Dec 23, 2026; see docs/pricing-per-business.md). */
export const UNIT_COST = {
  /** One agent call at the size the server allows, without the retry (docs/cost-model.md). */
  agentCall: 0.024,
  /** One desk message: up to about 3,000 tokens in and 400 out. */
  deskAi: 0.01,
  /** One email past Resend Pro's included 50,000 (overage price). */
  email: 0.0009,
  /** One Google Places Text Search with phone, website and hours (Enterprise fields, past the free 1,000). */
  search: 0.035,
  /** Stripe card fee plus Stripe Billing, as a share and a fixed part per charge. */
  stripeShare: 0.036,
  stripeFixed: 0.3,
};

/** Worst-case monthly cost of one business copy run to every cap, including Stripe's fee on the business fee. */
export function worstMonthlyCost(fee = BUSINESS_FEE, caps = BUSINESS_CAPS): { parts: Record<string, number>; total: number } {
  const emails = caps.coldEmailsPerDay * 30 + caps.deskAiPerMonth * 2 + 300; // cold email, desk replies and alerts, inbound mail
  const parts = {
    agent: caps.agentCallsPerDay * 30 * UNIT_COST.agentCall,
    desk: caps.deskAiPerMonth * UNIT_COST.deskAi,
    email: emails * UNIT_COST.email,
    search: caps.searchesPerMonth * UNIT_COST.search,
    stripe: fee * UNIT_COST.stripeShare + UNIT_COST.stripeFixed,
  };
  return { parts, total: Object.values(parts).reduce((a, b) => a + b, 0) };
}

/** Shared monthly bills that exist with or without customers: Vercel Pro, Supabase Pro, Resend Pro (assumptions). */
export const FIXED_MONTHLY = 65;
/** Businesses an operator may run while billing is off, so the site can be tried before Stripe is set up. */
export const PREVIEW_BUSINESSES = 3;
