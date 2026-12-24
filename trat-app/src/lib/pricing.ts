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
// Price per business (set by Sean, Dec 23, 2026). Browsing is free. Each business a user owns is billed monthly, and a
// user can own as many as they like, including several copies of the same one. Every business has its own price: at
// least a 60% margin on the worst case one copy can cost $TRAT, with every cap below hit. $TRAT also keeps 10% of what
// users' clients pay, taken by Stripe Connect as each payment goes through (server/connect.ts). Math in
// docs/pricing-per-business.md. Stripe charges whatever price is set there, so keep these in step with Stripe.
// ===========================================================================================
export const BUSINESS_FEE_IS_PLACEHOLDER = false;
/** Monthly fee per business copy, in US dollars. */
export const BUSINESS_FEES: Record<string, number> = {
  'commercial-roofing': 60,
  'commercial-maintenance': 60,
  'commercial-cleaning': 65,
  'collision-follow-up': 79,
  'med-spa-replies': 95,
  'paid-lead-replies': 105,
};
/** The lowest fee, for copy that talks about all businesses at once. */
export const LOWEST_BUSINESS_FEE = Math.min(...Object.values(BUSINESS_FEES));
/** Fee for one business, or null if it has no price (not for sale). */
export const businessFee = (bizId: string): number | null => (Object.prototype.hasOwnProperty.call(BUSINESS_FEES, bizId) ? BUSINESS_FEES[bizId] : null);
/** Share of what users' clients pay. Collected by Stripe Connect; nothing is collected until its keys are set. */
export const PLANNED_CUT = 0.1;

/**
 * Per-business limits per copy. deskAiPerMonth follows each business's lead volume (5 clients, about 5.5 AI messages
 * per lead plus 10% for sorting replies). leadsPerClientPerMonth, where set, stops AI replies for one client past
 * that many new leads in a month (the lead still reaches the owner).
 */
export const DESK_CAPS: Record<string, { deskAiPerMonth: number; leadsPerClientPerMonth?: number }> = {
  'commercial-roofing': { deskAiPerMonth: 550 },
  'commercial-maintenance': { deskAiPerMonth: 550 },
  'commercial-cleaning': { deskAiPerMonth: 750 },
  'collision-follow-up': { deskAiPerMonth: 1250 },
  'med-spa-replies': { deskAiPerMonth: 1840 },
  'paid-lead-replies': { deskAiPerMonth: 1550, leadsPerClientPerMonth: 50 },
};
export const deskCapFor = (bizId: string) => DESK_CAPS[bizId]?.deskAiPerMonth ?? BUSINESS_CAPS.deskAiPerMonth;

/** Hard limits per business copy. Every one is checked on the server before the cost happens. */
export const BUSINESS_CAPS = {
  /** Agent chat and drafting calls per day, per copy owned. */
  agentCallsPerDay: 8,
  /** AI-written desk messages per month, per copy, while billing is off (preview). Paid copies use DESK_CAPS. */
  deskAiPerMonth: 400,
  /** Emails to new companies per day from the one inbox in the fee, follow-ups included. */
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
  /** One dedicated sending inbox a month, with its share of a domain and warm-up (dearer of two providers checked). */
  inbox: 4.35,
  /** One Google Places Text Search with phone, website and hours (Enterprise fields, past the free 1,000). */
  search: 0.035,
  /** Stripe card fee plus Stripe Billing, as a share and a fixed part per charge. */
  stripeShare: 0.036,
  stripeFixed: 0.3,
};

/** Worst-case monthly cost of one business copy run to every cap, including Stripe's fee on the business fee. */
export function worstMonthlyCost(bizId: string, fee = businessFee(bizId) ?? 0): { parts: Record<string, number>; total: number } {
  const caps = { ...BUSINESS_CAPS, deskAiPerMonth: deskCapFor(bizId) };
  const emails = caps.deskAiPerMonth * 2 + 300; // desk replies and alerts, inbound mail, notices. Cold email has its own inbox.
  const parts = {
    agent: caps.agentCallsPerDay * 30 * UNIT_COST.agentCall,
    desk: caps.deskAiPerMonth * UNIT_COST.deskAi,
    email: emails * UNIT_COST.email,
    inbox: UNIT_COST.inbox,
    search: caps.searchesPerMonth * UNIT_COST.search,
    stripe: fee * UNIT_COST.stripeShare + UNIT_COST.stripeFixed,
  };
  return { parts, total: Object.values(parts).reduce((a, b) => a + b, 0) };
}

/** What a user pays a month for each extra sending inbox: its cost plus Stripe's fee on it, nothing more. */
export const EXTRA_INBOX_FEE = 4.5;

/** Shared monthly bills that exist with or without customers: Vercel Pro, Supabase Pro, Resend Pro (assumptions). */
export const FIXED_MONTHLY = 65;
/** Businesses a user may run while billing is off, so the site can be tried before Stripe is set up. */
export const PREVIEW_BUSINESSES = 3;
