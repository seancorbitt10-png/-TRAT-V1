import { useEffect, useMemo, useRef, useState } from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { Mic, Paperclip, SendHorizontal, Sparkles, Trash2 } from 'lucide-react';
import { useApp } from '../lib/store';
import { getBusiness } from '../lib/businesses';
import { runView } from '../lib/run';
import { askAgent, looksLikeSecret, SECRET_REPLY, type HelpContext } from '../lib/helper';
import { LIVE_AI, askLive } from '../lib/live';

/**
 * The chat bar. It answers questions about the step the person is on, from the blueprint's own directions.
 * Without a live server it is a rule-based helper, not an AI, and the thread says so. In a build with VITE_LIVE_AI=1 it asks the server function, and falls back to the rule-based helper if that fails.
 */
export function ChatBar() {
  const { state, say, clearChat, draft, setDraft } = useApp();
  const { pathname } = useLocation();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);

  // Which business the person is asking about: the one on screen if started, else the first that is waiting on them, else any.
  const ctx: HelpContext = useMemo(() => {
    const onPage = matchPath('/businesses/:id', pathname)?.params.id;
    const ids = Object.keys(state.started);
    const phaseOf = (id: string) => {
      const b = getBusiness(id);
      return b ? runView(b.steps, state.started[id], state.paused) : null;
    };
    const pick = (onPage && state.started[onPage] ? onPage : undefined) ?? ids.find((id) => phaseOf(id)?.phase === 'waiting') ?? ids[0];
    const b = pick ? getBusiness(pick) : undefined;
    const v = pick ? phaseOf(pick) : null;
    return { bizName: b?.name, step: v?.step, phase: v?.phase };
  }, [pathname, state.started, state.paused]);

  useEffect(() => {
    const focus = () => {
      input.current?.focus();
      input.current?.scrollIntoView({ block: 'nearest' });
    };
    window.addEventListener('trat:focus-chat', focus);
    return () => window.removeEventListener('trat:focus-chat', focus);
  }, []);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [state.chat.length]);

  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    setDraft('');
    // A pasted secret is never saved to the thread. The person is told once, and the text is dropped.
    if (looksLikeSecret(text)) {
      say('agent', SECRET_REPLY);
      return;
    }
    const before = state.chat;
    say('user', text);
    setBusy(true);
    try {
      let reply: string;
      if (LIVE_AI) {
        try {
          reply = await askLive(text, before, ctx);
        } catch {
          // Server down, not configured, or rate limited: still answer from the directions, and say so.
          reply = "(The AI assistant is unavailable right now, so this answer comes from your step's directions.)\n\n" + (await askAgent(text, ctx));
        }
      } else {
        reply = await askAgent(text, ctx);
      }
      say('agent', reply);
    } catch {
      say('agent', 'Something went wrong on my side. Try again, or follow the numbered directions on your step.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="glass shrink-0 !rounded-[24px] p-3"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      {state.chat.length > 0 && (
        <div className="mb-2 px-1">
          <div className="flex items-center justify-between gap-3 px-2 pb-1 text-xs text-muted">
            <span>{LIVE_AI ? 'AI assistant: it can be wrong. Never share passwords, card numbers or keys here.' : "Preview helper: answers come from your step's directions, not a live AI."}</span>
            <button type="button" className="inline-flex items-center gap-1 underline" onClick={clearChat}><Trash2 size={12} aria-hidden /> Clear</button>
          </div>
          <div ref={log} role="log" aria-live="polite" aria-label="Chat" className="scroll-thin flex max-h-[30vh] flex-col gap-2 overflow-y-auto pr-1">
            {state.chat.map((m) => (
              <p
                key={m.id}
                className={`m-0 max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[15px] leading-snug ${m.role === 'user' ? 'self-end bg-[var(--fill-strong)]' : 'self-start border border-line'}`}
              >
                <span className="sr-only">{m.role === 'user' ? 'You: ' : 'Agent: '}</span>
                {m.text}
              </p>
            ))}
            {busy && <p className="m-0 self-start px-2 text-sm text-muted" role="status">Thinking...</p>}
          </div>
        </div>
      )}
      {ctx.step && ctx.phase === 'waiting' && (
        <p className="m-0 mb-2 px-3 text-xs text-muted">Asking about: <span className="font-semibold text-fg">{ctx.step.title}</span></p>
      )}
      <div className="flex items-center gap-2 rounded-2xl border border-line bg-[var(--fill)] px-3">
        <Sparkles size={20} className="text-muted" aria-hidden />
        <input
          ref={input}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={ctx.step && ctx.phase === 'waiting' ? 'Stuck? Ask about this step...' : 'Message your agent...'}
          aria-label="Message your agent"
          autoComplete="off"
          className="h-12 min-w-0 flex-1 bg-transparent px-2 outline-none placeholder:text-faint"
        />
        <button type="button" className="btn max-sm:!hidden !border-0 !bg-transparent !px-2" disabled aria-label="Attach a file (coming soon)" title="Coming soon"><Paperclip size={18} /></button>
        <button type="button" className="btn max-sm:!hidden !border-0 !bg-transparent !px-2" disabled aria-label="Voice input (coming soon)" title="Coming soon"><Mic size={18} /></button>
        <button type="submit" className="btn btn-primary !size-10 !px-0" aria-label="Send message" disabled={busy}><SendHorizontal size={18} /></button>
      </div>
    </form>
  );
}
