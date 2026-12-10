import { Link } from 'react-router-dom';
import { Bot, CircleCheck } from 'lucide-react';
import { useApp } from '../lib/store';
import { getBusiness } from '../lib/businesses';
import { getPlaybook } from '../lib/playbook';
import { emptyWork, nextTask } from '../lib/work';

/** One line per started business: the next step in its plan. Sits at the top of the dashboard. */
export function RunsSummary() {
  const { state } = useApp();
  const rows = Object.keys(state.started)
    .map((id) => {
      const b = getBusiness(id);
      const pb = getPlaybook(id);
      return b && pb ? { b, next: nextTask(pb.tasks, state.work[id] ?? emptyWork()) } : null;
    })
    .filter((r): r is NonNullable<typeof r> => !!r);
  if (rows.length === 0) return null;
  return (
    <section className="glass p-5 sm:p-6" aria-label="What's next">
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {rows.map(({ b, next }) => (
          <li key={b.id} className="tile flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[var(--fill-strong)]">{next ? <Bot size={19} aria-hidden /> : <CircleCheck size={19} aria-hidden />}</span>
            <div className="min-w-[200px] flex-1">
              <div className="font-bold">{b.name}</div>
              <div className="text-sm text-muted">{state.paused ? 'Paused by your kill switch' : next ? `Next: ${next.title}` : 'Every step is done'}</div>
            </div>
            <Link to={`/businesses/${b.id}`} className="btn">Open</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
