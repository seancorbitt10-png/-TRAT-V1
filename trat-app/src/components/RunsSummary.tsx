import { Link } from 'react-router-dom';
import { Bot, CircleCheck, Hand, OctagonPause } from 'lucide-react';
import { useApp } from '../lib/store';
import { getBusiness } from '../lib/businesses';
import { GATE_LABEL, runView } from '../lib/run';

/** One line per started business: what the agent is doing, or what it is waiting on you for. Sits at the top of the dashboard. */
export function RunsSummary() {
  const { state } = useApp();
  const rows = Object.keys(state.started)
    .map((id) => {
      const b = getBusiness(id);
      return b ? { b, v: runView(b.steps, state.started[id], state.paused) } : null;
    })
    .filter((r): r is NonNullable<typeof r> => !!r)
    // People first: anything waiting on you goes to the top.
    .sort((a, c) => Number(c.v.phase === 'waiting') - Number(a.v.phase === 'waiting'));
  if (rows.length === 0) return null;

  return (
    <section className="glass p-5 sm:p-6" aria-label="What's happening now">
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {rows.map(({ b, v }) => {
          const waiting = v.phase === 'waiting' && v.step;
          return (
            <li key={b.id} className="tile flex flex-wrap items-center gap-x-4 gap-y-2 p-4" style={waiting ? { borderColor: 'color-mix(in srgb, var(--pos) 55%, var(--line))' } : undefined}>
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[var(--fill-strong)]">
                {v.phase === 'waiting' ? <Hand size={19} aria-hidden /> : v.phase === 'working' ? <Bot size={19} aria-hidden /> : v.phase === 'paused' ? <OctagonPause size={19} aria-hidden /> : <CircleCheck size={19} className="text-pos" aria-hidden />}
              </span>
              <div className="min-w-[200px] flex-1">
                <div className="font-bold">{b.name}</div>
                <div className="text-sm text-muted">
                  {v.phase === 'waiting' && v.step && <>Waiting on you: {v.step.title} ({GATE_LABEL[v.step.gate ?? 'info'].toLowerCase()}, about {v.step.minutes} min)</>}
                  {v.phase === 'working' && v.step && <>The agent is working: {v.step.title}</>}
                  {v.phase === 'paused' && <>Paused by your kill switch</>}
                  {v.phase === 'complete' && <>Every setup step is done</>}
                </div>
              </div>
              <Link to={`/businesses/${b.id}`} className={`btn ${waiting ? 'btn-primary' : ''}`}>{waiting ? 'See directions' : 'Open'}</Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
