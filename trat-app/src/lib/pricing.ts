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
