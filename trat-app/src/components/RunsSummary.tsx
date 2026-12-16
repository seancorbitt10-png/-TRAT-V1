import { Link } from 'react-router-dom';
import { Bot, CircleCheck } from 'lucide-react';
import { useApp } from '../lib/store';
import { getBusiness } from '../lib/businesses';
import { getPlaybook } from '../lib/playbook';
import { emptyWork, nextTask } from '../lib/work';

/** One line per running business: the next step in its plan. Sits at the top of the dashboard. */
export function RunsSummary() {
  const { state } = useApp();
  const rows = Object.entries(state.started)
    .map(([id, inst]) => {
      const b = getBusiness(inst.bizId);
      const pb = getPlaybook(inst.bizId);
      return b && pb ? { id, name: inst.name, next: nextTask(pb.tasks, state.work[id] ?? emptyWork()) } : null;
    })
    .filter((r): r is NonNullable<typeof r> => !!r);
  if (rows.length === 0) return null;
  return (
    <section className="glass p-5 sm:p-6" aria-label="What's next">
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {rows.map(({ id, name, next }) => (
          <li key={id} className="tile flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[var(--fill-strong)]">{next ? <Bot size={19} aria-hidden /> : <CircleCheck size={19} aria-hidden />}</span>
            <div className="min-w-[200px] flex-1">
              <div className="font-bold">{name}</div>
              <div className="text-sm text-muted">{state.paused ? 'Paused by your kill switch' : next ? `Next: ${next.title}` : 'Every step is done'}</div>
            </div>
            <Link to={`/run/${id}`} className="btn">Open</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
