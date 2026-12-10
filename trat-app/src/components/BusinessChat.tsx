import { useEffect, useRef } from 'react';
import { Check, Copy, Trash2 } from 'lucide-react';
import { useApp } from '../lib/store';
import { useBusy } from '../lib/busy';
import { useAgent } from '../lib/useAgent';
import type { Business } from '../types';
import { editArtifact, emptyWork, removeArtifact, setArtifactStatus } from '../lib/work';

/** The business's chat: everything the agent and the person have said, saved with the business. The input is the chat bar at the bottom of the screen. */
export function BusinessChat({ b }: { b: Business }) {
  const { state, patchWork } = useApp();
  const w = state.work[b.id] ?? emptyWork();
  const busy = useBusy(b.id);
  const { kickoff } = useAgent();
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [w.thread.length, busy]);

  return (
    <div className="flex flex-col gap-4">
      <section className="glass flex flex-col p-5" aria-label={`${b.name} Chat`}>
        <h2 className="text-2xl">{b.name} Chat</h2>
        <p className="mt-1 text-xs text-muted">AI agent: it can be wrong. Never share passwords, card numbers or keys here. Nothing is sent or published without you.</p>
        <div ref={log} role="log" aria-live="polite" className="scroll-thin mt-4 flex max-h-[55vh] min-h-[200px] flex-col gap-3 overflow-y-auto pr-1">
          {w.thread.length === 0 && !busy && (
            <div className="m-auto text-center">
              <p className="m-0 text-muted">Your agent hasn't started yet.</p>
              <button className="btn btn-primary mt-3" onClick={() => void kickoff(b.id)}>Get started</button>
            </div>
          )}
          {w.thread.map((m) => (
            <div key={m.id} className={`flex max-w-[92%] flex-col gap-1.5 ${m.role === 'user' ? 'self-end' : 'self-start'}`}>
              <p className={`m-0 whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[15px] leading-snug ${m.role === 'user' ? 'bg-[var(--fill-strong)]' : 'border border-line bg-[var(--fill)]'}`}>
                <span className="sr-only">{m.role === 'user' ? 'You: ' : 'Agent: '}</span>
                {m.text}
              </p>
              {m.note && <p className="m-0 px-2 text-xs text-muted">{m.note}</p>}
            </div>
          ))}
          {busy && <p className="m-0 self-start px-2 text-sm text-muted" role="status">Working on it...</p>}
        </div>
      </section>

      <section className="glass p-5">
        <h2 className="text-xl">Saved work</h2>
        <p className="mt-1 text-sm text-muted">Drafts your agent wrote. Edit anything. Approving only marks it reviewed: nothing is sent or posted on its own.</p>
        {w.artifacts.length === 0 ? (
          <p className="m-0 mt-3 text-muted">Nothing yet.</p>
        ) : (
          <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
            {w.artifacts.map((a) => (
              <li key={a.id} className="tile p-3">
                <details>
                  <summary className="flex cursor-pointer items-center gap-2 font-bold">
                    <span className="min-w-0 flex-1 truncate">{a.title}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${a.status === 'approved' ? 'border-[var(--pos)] text-pos' : 'border-line text-muted'}`}>{a.status === 'approved' ? 'Approved' : 'Draft'}</span>
                  </summary>
                  <textarea className="field mt-3 min-h-[200px] w-full" defaultValue={a.body} aria-label={`Edit ${a.title}`} onBlur={(e) => e.target.value !== a.body && patchWork(b.id, (x) => editArtifact(x, a.id, e.target.value))} />
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button className="btn" onClick={() => void navigator.clipboard?.writeText(a.body)}><Copy size={14} aria-hidden /> Copy</button>
                    <button className="btn" onClick={() => patchWork(b.id, (x) => setArtifactStatus(x, a.id, a.status === 'approved' ? 'draft' : 'approved'))}><Check size={14} aria-hidden /> {a.status === 'approved' ? 'Take back approval' : 'Approve'}</button>
                    <button className="btn" onClick={() => patchWork(b.id, (x) => removeArtifact(x, a.id))}><Trash2 size={14} aria-hidden /> Delete</button>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
