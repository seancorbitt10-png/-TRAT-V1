import { CircleDollarSign, Undo2 } from 'lucide-react';
import { useApp } from '../lib/store';
import { PLAN_LABEL, PLAN_ORDER } from '../types';
import { PLAN_FEE, PRICES_ARE_PLACEHOLDERS, REFUND } from '../lib/pricing';
import { money } from '../lib/businesses';
import { GoldCard } from '../components/GoldCard';

export default function Finance() {
  const { state } = useApp();
  return (
    <div className="flex flex-col gap-4">
      <header className="glass px-7 py-6 sm:px-9">
        <h1 className="text-[clamp(28px,3.6vw,44px)] leading-none">Finance</h1>
        <p className="mt-3 max-w-[66ch] text-muted">Your plan, what it costs and how refunds work. Billing is not connected in this prototype.</p>
      </header>

      <section className="glass grid items-center gap-8 p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <h2 className="text-xl">$TRAT business card</h2>
          <p className="mt-2 max-w-[48ch] text-muted">A planned card for spending across every business you run. Tap the card to flip it.</p>
          <p className="mt-3 text-sm text-faint">Coming with billing. Nothing here is a real card yet.</p>
        </div>
        <GoldCard holder={state.name} plan={PLAN_LABEL[state.plan]} />
      </section>

      <section className="glass p-7">
        <h2 className="flex items-center gap-2 text-xl"><CircleDollarSign size={19} aria-hidden /> Plans</h2>
        {PRICES_ARE_PLACEHOLDERS && <p className="mt-1 text-muted">These prices are placeholders. Final prices are not set.</p>}
        <ul className="m-0 mt-4 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-4">
          {PLAN_ORDER.map((p) => (
            <li key={p} className="tile p-4" style={state.plan === p ? { borderColor: 'var(--line-strong)', background: 'var(--fill-strong)' } : undefined}>
              <div className="flex items-center gap-2 font-bold"><span className="size-2 rounded-full" style={{ background: `var(--plan-${p})` }} />{PLAN_LABEL[p]}{state.plan === p && <span className="text-xs font-semibold text-muted">Your plan</span>}</div>
              <div className="mt-2 text-2xl font-extrabold tabular-nums">{PLAN_FEE[p] ? `${money(PLAN_FEE[p])}/mo` : 'Free'}</div>
            </li>
          ))}
        </ul>
        <p className="mt-4 max-w-[66ch] text-sm text-faint">Your plan fee is charged whether or not your businesses earn.</p>
      </section>

      <section className="glass p-7">
        <h2 className="flex items-center gap-2 text-xl"><Undo2 size={19} aria-hidden /> Refunds (draft, not yet reviewed by a lawyer)</h2>
        <p className="mt-2 max-w-[66ch] text-muted">{REFUND.rule}</p>
        <ul className="m-0 mt-3 flex list-disc flex-col gap-1.5 pl-5 text-muted">{REFUND.limits.map((t) => <li key={t}>{t}</li>)}</ul>
        <p className="mt-4 max-w-[66ch] text-sm text-faint">The refund is based on cost so that someone who earned money cannot simply take it back. Once your business makes its first sale, the window closes.</p>
      </section>
    </div>
  );
}
