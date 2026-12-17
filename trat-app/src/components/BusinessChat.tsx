import { useEffect, useRef } from 'react';
import { Check, Copy, ShieldAlert, Trash2 } from 'lucide-react';
import { useAuth } from '../lib/authctx';
import { decideAction, plainActionResult } from '../lib/agent';
import { useApp } from '../lib/store';
import { useBusy } from '../lib/busy';
import { useAgent } from '../lib/useAgent';
import { editArtifact, emptyWork, removeArtifact, setActionStatus, setArtifactStatus, type ActionCard } from '../lib/work';

/** Shows exactly what an approved action will send, so the person approves the real content, not a summary. */
function Details({ input }: { input: Record<string, unknown> }) {
  return (
    <dl className="m-0 mt-2 grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[max-content_1fr]">
      {Object.entries(input).map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="font-semibold text-muted">{k.replace(/_/g, ' ')}</dt>
          <dd className="m-0 max-h-40 overflow-auto whitespace-pre-wrap break-words">{typeof v === 'string' ? v : Array.isArray(v) ? v.map((x) => (typeof x === 'object' && x ? Object.values(x as object).join(' ') : String(x))).join('\n') : JSON.stringify(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One running copy's chat: everything the agent and the person have said, saved with that copy. The input is the chat bar at the bottom of the screen. */
export function BusinessChat({ id, name }: { id: string; name: string }) {
  const { state, patchWork } = useApp();
  const w = state.work[id] ?? emptyWork();
  const busy = useBusy(id);
  const { kickoff } = useAgent();
  const auth = useAuth();
  const log = useRef<HTMLDivElement>(null);
  const pending = (w.actions ?? []).filter((a) => a.status === 'pending' || a.status === 'working');
  const decided = (w.actions ?? []).filter((a) => a.status !== 'pending' && a.status !== 'working').slice(-5).reverse();
  const decide = async (a: ActionCard, op: 'approve' | 'reject') => {
    if (state.paused && op === 'approve') return patchWork(id, (x) => setActionStatus(x, a.id, 'cancelled', 'Your kill switch is on, so this was cancelled.'));
    patchWork(id, (x) => setActionStatus(x, a.id, 'working'));
    const r = plainActionResult(await decideAction(await auth.token(), a.id, op), op);
    patchWork(id, (x) => setActionStatus(x, a.id, r.status, r.outcome));
  };
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [w.thread.length, busy]);

  return (
    <div className="flex flex-col gap-4">
      <section className="glass flex flex-col p-5" aria-label={`${name} Chat`}>
        <h2 className="text-2xl">{name} Chat</h2>
        <p className="mt-1 text-xs text-muted">AI agent: it can be wrong. Never share passwords, card numbers or keys here. Nothing is sent or published without you.</p>
        <div ref={log} role="log" aria-live="polite" className="scroll-thin mt-4 flex max-h-[55vh] min-h-[200px] flex-col gap-3 overflow-y-auto pr-1">
          {w.thread.length === 0 && !busy && (
            <div className="m-auto text-center">
              <p className="m-0 text-muted">Your agent hasn't started yet.</p>
              <button className="btn btn-primary mt-3" onClick={() => void kickoff(id)}>Get started</button>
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

      {pending.length > 0 && (
        <section className="glass p-5" aria-label="Waiting for your approval">
          <h2 className="text-xl">Waiting for your approval</h2>
          <p className="mt-1 text-sm text-muted">The agent proposed these. Nothing happens unless you press Approve, and you approve each one every time.</p>
          <ul className="m-0 mt-3 flex list-none flex-col gap-3 p-0">
            {pending.map((a) => (
              <li key={a.id} className="tile p-4" style={a.customerFacing ? { borderColor: 'color-mix(in srgb, var(--plan-pro) 55%, var(--line))' } : undefined}>
                <div className="flex items-start gap-2">
                  {a.customerFacing && <ShieldAlert size={18} className="mt-0.5 shrink-0" style={{ color: 'var(--plan-pro)' }} aria-hidden />}
                  <div className="min-w-0 flex-1">
                    <div className="font-bold">{a.label}</div>
                    <p className="m-0 mt-1">{a.summary}</p>
                    {a.customerFacing && <p className="m-0 mt-1 text-sm font-semibold">This reaches real people.</p>}
                    <details className="mt-2"><summary className="cursor-pointer text-sm underline">See exactly what will be sent</summary><Details input={a.input} /></details>
                    {a.outcome && <p className="m-0 mt-2 text-sm text-muted" role="status">{a.outcome}</p>}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="btn btn-primary" disabled={a.status === 'working'} onClick={() => void decide(a, 'approve')}>{a.status === 'working' ? 'Working...' : 'Approve'}</button>
                  <button className="btn" disabled={a.status === 'working'} onClick={() => void decide(a, 'reject')}>Cancel</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {decided.length > 0 && (
        <section className="glass p-5" aria-label="Recent actions">
          <h2 className="text-lg">Recent actions</h2>
          <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0 text-sm">
            {decided.map((a) => (
              <li key={a.id}><span className="font-semibold">{a.label}:</span> <span className="text-muted">{a.outcome ?? a.status}</span></li>
            ))}
          </ul>
        </section>
      )}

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
                  <textarea className="field mt-3 min-h-[200px] w-full" defaultValue={a.body} aria-label={`Edit ${a.title}`} onBlur={(e) => e.target.value !== a.body && patchWork(id, (x) => editArtifact(x, a.id, e.target.value))} />
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button className="btn" onClick={() => void navigator.clipboard?.writeText(a.body)}><Copy size={14} aria-hidden /> Copy</button>
                    <button className="btn" onClick={() => patchWork(id, (x) => setArtifactStatus(x, a.id, a.status === 'approved' ? 'draft' : 'approved'))}><Check size={14} aria-hidden /> {a.status === 'approved' ? 'Take back approval' : 'Approve'}</button>
                    <button className="btn" onClick={() => patchWork(id, (x) => removeArtifact(x, a.id))}><Trash2 size={14} aria-hidden /> Delete</button>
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
