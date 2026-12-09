import { Link } from 'react-router-dom';
import { Eye, Link2, Scale } from 'lucide-react';
import { BUSINESSES } from '../lib/businesses';
import { PlanBadge } from '../components/Badges';

const STAGE = { planned: 'Blueprint written', 'in-testing': 'In testing', 'setup-tested': 'Setup tested' } as const;

export default function Results() {
  const verified = 0;
  return (
    <div className="flex flex-col gap-4">
      <header className="glass px-7 py-6 sm:px-9">
        <h1 className="text-[clamp(28px,3.6vw,44px)] leading-none">Results</h1>
        <p className="mt-3 max-w-[66ch] text-muted">The public record of what $TRAT businesses actually earned, including the ones that earned nothing. Nothing here is a promise about your results.</p>
      </header>

      <section className="glass p-7">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
          <div><div className="text-5xl font-extrabold leading-none tabular-nums">{verified}</div><div className="mt-1 text-muted">verified results so far</div></div>
          <div><div className="text-5xl font-extrabold leading-none tabular-nums">{BUSINESSES.length}</div><div className="mt-1 text-muted">blueprints written</div></div>
          <div><div className="text-5xl font-extrabold leading-none tabular-nums">{BUSINESSES.filter((b) => b.status === 'in-testing').length}</div><div className="mt-1 text-muted">in testing now</div></div>
        </div>
        <p className="mt-5 max-w-[66ch] text-muted">No business has a verified result yet. We will not show estimates here as if they were results. Until real numbers exist, this page stays empty on purpose.</p>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="glass p-7"><h2 className="flex items-center gap-2 text-xl"><Link2 size={19} aria-hidden /> Verified, not typed in</h2><p className="mt-2 text-muted">Revenue is read from the payment account itself, such as Stripe or Polar, through read-only access you grant. You cannot edit a number, and neither can we.</p></section>
        <section className="glass p-7"><h2 className="flex items-center gap-2 text-xl"><Scale size={19} aria-hidden /> Losses included</h2><p className="mt-2 text-muted">Every business shows revenue, costs and the plan fee. Businesses that lost money or earned nothing are listed the same way as the rest.</p></section>
        <section className="glass p-7"><h2 className="flex items-center gap-2 text-xl"><Eye size={19} aria-hidden /> Private by default</h2><p className="mt-2 text-muted">Nothing about you is public unless you opt in. Public entries show the business type and the numbers, not your name.</p></section>
      </div>

      <section className="glass p-7">
        <h2 className="text-xl">Where each business stands</h2>
        <ul className="m-0 mt-4 flex list-none flex-col gap-2 p-0">
          {BUSINESSES.map((b) => (
            <li key={b.id} className="tile flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
              <Link to={`/businesses/${b.id}`} className="min-w-[200px] flex-1 font-bold">{b.name}</Link>
              <PlanBadge plan={b.plan} />
              <span className="w-[150px] text-sm text-muted">{STAGE[b.status]}</span>
              <span className="w-[130px] text-sm text-muted">No verified revenue</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
