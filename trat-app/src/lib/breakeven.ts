import type { Business, PlanId } from '../types';
import { PLAN_FEE, PLAN_SHARE } from './pricing';

export interface BreakEven {
  fee: number;
  /** Monthly profit you need, best case and worst case running cost. */
  needLow: number;
  needHigh: number;
  /** Units needed. unitsBest uses the best profit per unit, unitsWorst the conservative one. null = cannot be covered at the conservative end. */
  unitsBest: number;
  unitsWorst: number | null;
  nothingToClear: boolean;
}

const ceil = (n: number) => Math.max(1, Math.ceil(n - 1e-9));

/** How many paying units it takes for the business to cover a plan fee plus its running costs. */
export function breakEven(b: Business, plan: PlanId = b.plan): BreakEven | null {
  if (!b.unit) return null;
  const fee = PLAN_FEE[plan];
  const needLow = fee + b.monthlyRunCost.min;
  const needHigh = fee + b.monthlyRunCost.max;
  if (needHigh === 0) return { fee, needLow, needHigh, unitsBest: 0, unitsWorst: 0, nothingToClear: true };
  // The revenue share is taken off each unit's price (conservative: the first $200 a month is share-free, which this ignores).
  const share = PLAN_SHARE[plan];
  const min = b.unit.profitPerUnit.min - share * b.unit.pricePerUnit.min;
  const max = b.unit.profitPerUnit.max - share * b.unit.pricePerUnit.max;
  return {
    fee,
    needLow,
    needHigh,
    unitsBest: ceil(needLow / max),
    unitsWorst: min > 0 ? ceil(needHigh / min) : null,
    nothingToClear: false,
  };
}

export type Pace = 'fast' | 'medium' | 'slow';
/** How quickly money can start, judged from months to first revenue. Not a promise. */
export function pace(b: Business): Pace {
  const m = b.timeline.firstRevenueMonths.max;
  return m <= 2 ? 'fast' : m <= 4 ? 'medium' : 'slow';
}
export const PACE_LABEL: Record<Pace, string> = { fast: 'Faster to first revenue', medium: 'Takes a few months', slow: 'Slow burn' };

/** Share of your setup time that $TRAT handles, from the step list. */
export function automationShare(b: Business) {
  const total = b.steps.reduce((n, s) => n + s.minutes, 0);
  if (!total) return { trat: 0, partial: 0, you: 0, total: 0 };
  const sum = (f: (s: Business['steps'][number]) => boolean) => b.steps.filter(f).reduce((n, s) => n + s.minutes, 0);
  const trat = sum((s) => s.who === 'trat' && s.automation === 'api');
  const partial = sum((s) => s.automation === 'partial' || (s.who === 'trat' && s.automation !== 'api'));
  return { trat, partial, you: total - trat - partial, total };
}
