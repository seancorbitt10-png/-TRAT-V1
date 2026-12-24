import { useMemo, useState } from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { ChevronUp, SendHorizontal } from 'lucide-react';
import { useApp } from '../lib/store';
import { pickInstance } from '../lib/instances';
import { useBusy } from '../lib/busy';
import { useAgent } from '../lib/useAgent';
import { emptyWork } from '../lib/work';
import { useOnline } from '../lib/online';

/** The agent chat bar. On every page once a business is running. It talks to the running copy you are looking at, or else the one you started most recently. */
export function BottomChat() {
  const { state } = useApp();
  const { pathname } = useLocation();
  const { send } = useAgent();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);

  const bizId = useMemo(() => pickInstance(state.started, matchPath('/run/:id', pathname)?.params.id), [pathname, state.started]);
  const b = bizId ? state.started[bizId] : undefined;
  const busy = useBusy(bizId);
  const online = useOnline();
  const off = state.paused || !online;
  const recent = bizId ? (state.work[bizId] ?? emptyWork()).thread.slice(-4) : [];

  const submit = () => {
    const v = text.trim();
    if (!v || !bizId || busy || off) return;
    setText('');
    setOpen(true);
    void send(bizId, v);
  };

  // Nobody to talk to before a business is running, so there is no bar taking up the screen.
  if (!b) return null;
  return (
    <form className="shrink-0 border-t border-line bg-surface px-4 py-2 sm:px-7 lg:px-10 lg:py-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className="mx-auto max-w-[1100px]">
        {recent.length > 0 && open && (
          <div role="log" aria-live="polite" className="scroll-thin mb-2 flex max-h-[26vh] flex-col gap-2 overflow-y-auto pr-1 pt-1">
            {recent.map((m) => (
              <p key={m.id} className={`m-0 max-w-[88%] whitespace-pre-wrap rounded-lg px-4 py-2 leading-snug ${m.role === 'user' ? 'self-end bg-surface-2' : 'self-start border border-line'}`}><span className="sr-only">{m.role === 'user' ? 'You: ' : 'Agent: '}</span>{m.text}</p>
            ))}
            {busy && <p className="m-0 px-2 text-sm text-muted" role="status">Working on it...</p>}
          </div>
        )}
        <div className="flex items-center gap-2">
          {recent.length > 0 && (
            <button type="button" className="btn btn-icon btn-quiet shrink-0" aria-label={open ? 'Hide the last messages' : 'Show the last messages'} aria-expanded={open} onClick={() => setOpen(!open)}>
              <ChevronUp size={20} className={open ? 'rotate-180' : ''} aria-hidden />
            </button>
          )}
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            disabled={!bizId || off}
            placeholder={state.paused ? 'Paused. Resume in Settings to message your agent.' : !online ? "You're offline. Your agent needs a connection." : `Ask your agent about ${b.name}`}
            aria-label={`Message your agent about ${b.name}`}
            autoComplete="off"
            className="field min-w-0 flex-1"
          />
          <button type="submit" className="btn btn-icon shrink-0" aria-label="Send message" disabled={!bizId || busy || off}><SendHorizontal size={18} /></button>
        </div>
      </div>
    </form>
  );
}
