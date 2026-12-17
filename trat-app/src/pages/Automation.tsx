import { History, Lock, OctagonX, ShieldCheck, Wallet } from 'lucide-react';
import { useApp } from '../lib/store';
import { APPROVAL_TYPES, tierOf } from '../lib/approvals';
import { usePause } from '../lib/usePause';

export default function Automation() {
  const { state, set } = useApp();
  const { pause, message: pauseMsg } = usePause();
  return (
    <div className="flex flex-col gap-4">
      <header className="glass px-7 py-6 sm:px-9">
        <h1 className="text-[clamp(28px,3.6vw,44px)] leading-none">Automation and safety</h1>
        <p className="mt-3 max-w-[66ch] text-muted">You decide what $TRAT does on its own. Anything public, anything that costs money and anything sent to your customers always waits for you.</p>
      </header>

      <section className="glass p-7" style={state.paused ? { borderColor: 'var(--neg)' } : undefined}>
        <h2 className="flex items-center gap-2 text-xl"><OctagonX size={19} aria-hidden /> Kill switch</h2>
        <p className="mt-1 max-w-[62ch] text-muted">Stops every action in your accounts right away. Your accounts, your money and your customers stay yours. In the real app this also revokes $TRAT's sign-in tokens.</p>
        <div className="mt-4"><button className="btn" aria-pressed={state.paused} onClick={() => void pause(!state.paused)}>{state.paused ? 'Resume everything' : 'Pause everything'}</button>{pauseMsg && <p className="m-0 mt-2 text-sm" role="status">{pauseMsg}</p>}</div>
      </section>

      <section className="glass p-7">
        <h2 className="flex items-center gap-2 text-xl"><ShieldCheck size={19} aria-hidden /> What needs your approval</h2>
        <ul className="m-0 mt-4 flex list-none flex-col gap-2 p-0">
          {APPROVAL_TYPES.map((t) => {
            const tier = tierOf(state.tiers, t);
            return (
              <li key={t.id} className="tile flex flex-wrap items-center gap-x-5 gap-y-2 p-4">
                <div className="min-w-[220px] flex-1"><div className="font-bold">{t.label}</div><div className="text-sm text-muted">{t.hint}</div></div>
                {t.locked ? (
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted"><Lock size={14} aria-hidden /> Always asks you</span>
                ) : (
                  <div className="tile flex p-1" role="group" aria-label={t.label}>
                    <button className="chip" aria-pressed={tier === 'ask'} onClick={() => set({ tiers: { ...state.tiers, [t.id]: 'ask' } })}>Ask me</button>
                    <button className="chip" aria-pressed={tier === 'auto'} onClick={() => set({ tiers: { ...state.tiers, [t.id]: 'auto' } })}>Do it</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-sm text-faint">Locked rows cannot be turned off, even in hands-off mode.</p>
      </section>

      <section className="glass p-7">
        <h2 className="flex items-center gap-2 text-xl"><Wallet size={19} aria-hidden /> Monthly spend cap: ${state.spendCap}</h2>
        <p className="mt-1 max-w-[62ch] text-muted">The most $TRAT may spend for you in a month, on things like ads or tools. At $0 it can never spend. A request above the cap is refused, not queued.</p>
        <label className="mt-4 block max-w-[360px]"><span className="sr-only">Monthly spend cap</span><input type="range" min={0} max={200} step={5} value={state.spendCap} onChange={(e) => set({ spendCap: +e.target.value })} className="w-full accent-[var(--accent-solid)]" /></label>
      </section>

      <section className="glass p-7">
        <h2 className="flex items-center gap-2 text-xl"><History size={19} aria-hidden /> Activity log</h2>
        <p className="mt-1 text-muted">Every action and every change to these settings is recorded here. In the real app the log cannot be edited.</p>
        {state.audit.length === 0 ? (
          <p className="mt-4 text-muted">Nothing yet. Changes you make will appear here.</p>
        ) : (
          <ul className="m-0 mt-4 flex list-none flex-col gap-1.5 p-0">
            {state.audit.slice(0, 20).map((a) => (
              <li key={a.at + a.text} className="tile flex flex-wrap justify-between gap-2 px-4 py-2.5"><span>{a.text}</span><span className="text-sm text-muted tabular-nums">{new Date(a.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
