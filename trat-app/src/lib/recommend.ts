import type { Business, PlanId, Skill } from '../types';
import { planRank } from '../types';

const SKILL: Record<Skill, number> = { novice: 0, intermediate: 1, advanced: 2 };

/** Simple fit score from the user's survey answers. Higher is a better fit. */
export function fitScore(b: Business, user: { skill: Skill; budget: number; plan: PlanId }) {
  let s = 100;
  s -= Math.abs(SKILL[b.skill] - SKILL[user.skill]) * 18;
  s -= Math.max(0, b.setupCost.max - user.budget) / 4;
  if (planRank(b.plan) > planRank(user.plan)) s -= 12;
  if (b.status === 'setup-tested') s += 10;
  if (b.status === 'planned') s -= 8;
  return s;
}
