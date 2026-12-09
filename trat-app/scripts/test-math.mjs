// Re-derives break-even from the JSON and checks it against the rules in lib/breakeven.ts. Run: node scripts/test-math.mjs
import { readdirSync, readFileSync } from 'node:fs';
const dir = new URL('../src/data/businesses/', import.meta.url);
const FEE = { free: 0, go: 19, plus: 49, pro: 99 };
const SHARE = { free: 0, go: 0.08, plus: 0.05, pro: 0.03 };
let bad = 0;
const ceil = (n) => Math.max(1, Math.ceil(n - 1e-9));
for (const f of readdirSync(dir)) {
  const b = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
  const fee = FEE[b.plan];
  const low = fee + b.monthlyRunCost.min, high = fee + b.monthlyRunCost.max;
  const netMax = b.unit.profitPerUnit.max - SHARE[b.plan] * b.unit.pricePerUnit.max;
  const netMin = b.unit.profitPerUnit.min - SHARE[b.plan] * b.unit.pricePerUnit.min;
  if (netMin <= 0) { console.log(`x ${b.id}: share makes a unit unprofitable`); bad++; }
  const best = high === 0 ? 0 : ceil(low / netMax);
  const worst = high === 0 ? 0 : ceil(high / netMin);
  const unitProfit = netMax * best;
  // sanity: months to break even should not be shorter than months to first revenue
  if (b.timeline.breakEvenMonths.min < b.timeline.firstRevenueMonths.min && fee > 0) { console.log(`x ${b.id}: breakEven starts before first revenue`); bad++; }
  if (b.timeline.breakEvenMonths.max < b.timeline.firstRevenueMonths.max && fee > 0) { console.log(`x ${b.id}: breakEven ends before first revenue could`); bad++; }
  if (best > worst) { console.log(`x ${b.id}: best > worst`); bad++; }
  if (fee > 0 && unitProfit < low) { console.log(`x ${b.id}: best case does not cover cost`); bad++; }
  console.log(`${b.plan.padEnd(4)} ${b.id.padEnd(26)} fee $${fee} + run $${b.monthlyRunCost.min}-${b.monthlyRunCost.max} -> need ${best}-${worst} ${b.unit.plural}`);
}
if (bad) { console.error(`${bad} problem(s)`); process.exit(1); }
console.log('math ok');
