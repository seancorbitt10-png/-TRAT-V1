import { Bot, CircleCheck, OctagonPause, Undo2 } from 'lucide-react';
import type { Business } from '../types';
import { useApp } from '../lib/store';
import { PREVIEW_AGENT_SECONDS, runView, type Run } from '../lib/run';
import { Handoff } from './Handoff';

/** What a started business is doing right now: the agent working, the user's turn, paused, or finished. */
export function RunPanel({ b, run }: { b: Business; run: Run }) {
  const { state, undoStep } = useApp();
  const v = runView(b.steps, run, state.paused);

  return (
    <div className="flex flex-col gap-3" role="region" aria-label={`${b.name} progress`}>
      {v.phase === 'waiting' && v.step && <Handoff key={v.step.id} biz={b} step={v.step} position={v.position} total={v.total} />}

      {v.phase === 'working' && v.step && (
        <section className="glass p-6 sm:p-8" aria-live="polite">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-2xl bg-[var(--fill-strong)]"><Bot size={20} aria-hidden /></span>
            <div className="min-w-0">
              <h2 className="text-2xl leading-tight">The agent is working: {v.step.title}</h2>
              <p className="m-0 text-sm text-muted">Step {v.position} of {v.total}. You don't need to do anything. It will notify you when it needs you.</p>
            </div>
          </div>
          <div className="indeterminate mt-5" role="progressbar" aria-label="Agent working" />
          <ul className="m-0 mt-5 flex list-disc flex-col gap-1.5 pl-5 text-muted">{v.step.instructions.map((t, i) => <li key={i}>{t}</li>)}</ul>
          <p className="m-0 mt-5 rounded-2xl border border-line p-3 text-sm text-muted">
            Preview build: the agent's work is simulated here, so this step finishes by itself after about {PREVIEW_AGENT_SECONDS} seconds and produces nothing real.
          </p>
        </section>
      )}

      {v.phase === 'paused' && (
        <section className="glass flex items-start gap-3 p-6" style={{ borderColor: 'var(--plan-pro)' }}>
          <OctagonPause size={22} className="mt-0.5 shrink-0" aria-hidden />
          <p className="m-0"><span className="font-bold">Paused by your kill switch.</span> Nothing will run, and nothing is waiting on you, until you turn it off in Settings.</p>
        </section>
      )}

      {v.phase === 'complete' && (
        <section className="glass flex items-start gap-3 p-6" aria-live="polite">
          <CircleCheck size={22} className="mt-0.5 shrink-0 text-pos" aria-hidden />
          <p className="m-0"><span className="font-bold">Every setup step is done.</span> Setup is not the same as earning. Winning clients is still the part that takes work.</p>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 px-2 text-sm text-muted">
        <span>{v.phase === 'complete' ? 'Setup finished.' : `About ${v.yourMinutesLeft} min of your time left across the whole setup.`}</span>
        {run.done.length > 0 && (
          <button className="inline-flex items-center gap-1.5 underline" onClick={() => undoStep(b.id)}><Undo2 size={14} aria-hidden /> Undo the last step</button>
        )}
      </div>
    </div>
  );
}
