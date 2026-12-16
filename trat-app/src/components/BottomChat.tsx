import { useMemo, useState } from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { ChevronUp, SendHorizontal, Sparkles } from 'lucide-react';
import { useApp } from '../lib/store';
import { pickInstance } from '../lib/instances';
import { useBusy } from '../lib/busy';
import { useAgent } from '../lib/useAgent';
import { emptyWork } from '../lib/work';
import { useOnline } from '../lib/online';

/** The agent chat bar. Always on screen. It talks to the running copy you are looking at, or else the one you started most recently. */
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

  return (
    <form className="glass shrink-0 !rounded-[24px] p-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      {b && recent.length > 0 && (
        <div className="mb-2 px-1">
          <button type="button" className="inline-flex items-center gap-1 px-2 pb-1 text-xs text-muted" aria-expanded={open} onClick={() => setOpen(!open)}>
            <ChevronUp size={13} className={open ? 'rotate-180' : ''} aria-hidden /> {b.name} Chat
          </button>
          {open && (
            <div role="log" aria-live="polite" className="scroll-thin flex max-h-[26vh] flex-col gap-2 overflow-y-auto pr-1">
              {recent.map((m) => (
                <p key={m.id} className={`m-0 max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-[15px] leading-snug ${m.role === 'user' ? 'self-end bg-[var(--fill-strong)]' : 'self-start border border-line bg-[var(--fill)]'}`}>{m.text}</p>
              ))}
              {busy && <p className="m-0 px-2 text-sm text-muted" role="status">Working on it...</p>}
            </div>
          )}
        </div>
      )}
      <div className="flex items-center gap-2 rounded-2xl border border-line bg-[var(--fill)] px-3">
        <Sparkles size={20} className="text-muted" aria-hidden />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={1000}
          disabled={!bizId || off}
          placeholder={state.paused ? 'Everything is paused. Resume in Settings to message your agent.' : !online ? "You're offline. Your agent needs a connection." : b ? `Message your agent about ${b.name}...` : 'Start a business and your agent will work on it with you'}
          aria-label="Message your agent"
          autoComplete="off"
          className="h-12 min-w-0 flex-1 bg-transparent px-2 outline-none placeholder:text-faint disabled:cursor-not-allowed"
        />
        <button type="submit" className="btn btn-primary !size-10 !px-0" aria-label="Send message" disabled={!bizId || busy || off}><SendHorizontal size={18} /></button>
      </div>
    </form>
  );
}
