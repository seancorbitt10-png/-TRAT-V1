import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Link, matchPath, useLocation } from 'react-router-dom';
import { ChevronUp, X } from 'lucide-react';
import { useApp } from '../lib/store';
import { pickInstance } from '../lib/instances';
import { useBusy } from '../lib/busy';
import { useAgent } from '../lib/useAgent';
import { emptyWork } from '../lib/work';
import { useOnline } from '../lib/online';
import { ACCEPT, type AgentFile } from '../lib/attach';
import { readFile } from '../lib/attachBrowser';
import { useVoice } from '../lib/voice';
import { Popover } from './Popover';
import { ClipIcon, MicIcon, SendIcon, SparkIcon } from './glyphs';

const LOCKED = 'Start a business to unlock the agent';
/** The look of the line you write on, shared with the button that stands there before the first business. */
const LINE = 'ml-1 h-full min-w-0 flex-1 rounded-xl border-0 bg-transparent px-1.5 text-[16px] font-[430] tracking-[-0.038em] [word-spacing:0.08em] lg:ml-[14px] lg:px-2 lg:text-[19.8px]';

/** The message bar at the foot of every page. It talks to the business you are looking at, or else the one
 *  picked on the dashboard. Before the first business, pressing any part of it says what unlocks it. */
export function BottomChat() {
  const { state, active } = useApp();
  const { pathname } = useLocation();
  const { send } = useAgent();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<AgentFile | null>(null);
  const [note, setNote] = useState('');
  const [reading, setReading] = useState('');
  const pick = useRef<HTMLInputElement>(null);
  const voice = useVoice((t) => setText(t.slice(0, 1000)));

  const bizId = useMemo(() => pickInstance(state.started, matchPath('/run/:id', pathname)?.params.id ?? active), [pathname, state.started, active]);
  const b = bizId ? state.started[bizId] : undefined;
  const busy = useBusy(bizId);
  const online = useOnline();
  const off = state.paused || !online;
  // Nobody to talk to yet. Paused and offline come first, because then a business would not help either.
  const locked = !bizId && !off;
  const [ask, setAsk] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const pressed = useRef<HTMLElement | null>(null);
  useEffect(() => setAsk(false), [pathname, locked]);
  const unlock = (e: MouseEvent<HTMLElement>) => {
    pressed.current = (e.target as Element).closest('button') ?? e.currentTarget.querySelector('button');
    setAsk(true);
  };
  const opens = locked ? { 'aria-haspopup': 'dialog' as const, 'aria-expanded': ask } : {};
  const recent = bizId ? (state.work[bizId] ?? emptyWork()).thread.slice(-4) : [];
  const many = Object.keys(state.started).length > 1;

  const submit = () => {
    const v = text.trim() || (file ? (file.image ? 'Look at this picture and tell me what matters in it.' : 'Read this file and tell me what matters in it.') : '');
    if (!v || !bizId || busy || off || reading) return;
    voice.stop();
    setText('');
    setFile(null);
    setNote('');
    setOpen(true);
    void send(bizId, v, file ?? undefined);
  };
  const attach = async (f: File | undefined) => {
    if (!f) return;
    voice.clear();
    setFile(null);
    setNote('');
    setReading(f.name);
    const r = await readFile(f);
    setReading('');
    if ('error' in r) { setFile(null); setNote(r.error); return; }
    setFile(r);
    setNote(r.note || (r.cut ? 'It is a long file, so your agent reads the first 6,000 characters, about 2 pages.' : ''));
  };
  const say = reading ? `Reading ${reading}...` : note || voice.say;

  return (
    <form className="panel shrink-0 px-3 py-2.5 max-lg:mx-3 lg:px-[23px] lg:py-4" aria-label="Message your agent" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      {b && open && recent.length > 0 && (
        <div role="log" aria-live="polite" className="scroll-thin mb-3 flex max-h-[26vh] flex-col gap-2 overflow-y-auto pr-1 pt-1">
          <p className="m-0 px-1 text-[15px] text-muted">Your agent for {b.name}</p>
          {recent.map((m) => (
            <p key={m.id} className={`m-0 max-w-[88%] whitespace-pre-wrap rounded-[18px] border px-4 py-2 leading-snug ${m.role === 'user' ? 'self-end border-[#6a22e4] bg-[#2a0f68]' : 'self-start border-[var(--edge-faint)] bg-[#0c0c0d]'}`}><span className="sr-only">{m.role === 'user' ? 'You: ' : 'Agent: '}</span>{m.text}</p>
          ))}
          {busy && <p className="m-0 px-2 text-[15px] text-muted" role="status">Working on it...</p>}
        </div>
      )}
      {(file || say) && (
        <div className="mb-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-[15px]" role="status">
          {file && <span className="tag !min-h-[34px] max-w-full !pr-1">{file.image ? <img src={file.image} alt="" className="-ml-1.5 size-[28px] rounded-[9px] object-cover" /> : <ClipIcon size={16} />}<span className="max-w-[40ch] truncate">{file.name}</span><button type="button" className="grid size-7 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-fg" aria-label={`Take ${file.name} off`} onClick={() => { setFile(null); setNote(''); }}><X size={16} aria-hidden /></button></span>}
          {say && <span className="text-muted">{say}</span>}
        </div>
      )}
      <div ref={bar} className="flex items-center gap-2 lg:gap-[13px]" onClick={locked ? unlock : undefined}>
        <div className="pill sheen flex h-[52px] min-w-0 flex-1 items-center pl-2.5 pr-1 lg:h-[60px] lg:pl-[25px] lg:pr-[4px]" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.querySelector('input')?.focus(); }}>
          {recent.length > 0 && b ? (
            <button type="button" className="-ml-1.5 grid h-11 w-9 lg:-ml-2 lg:w-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-fg hover:bg-white/10" aria-label={open ? 'Hide the last messages' : 'Show the last messages'} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? <ChevronUp size={26} className="rotate-180" aria-hidden /> : <SparkIcon size={30} className="max-lg:size-6" />}
            </button>
          ) : <SparkIcon size={30} className="shrink-0 max-lg:size-6" />}
          {locked ? <button type="button" {...opens} aria-label={`Message your agent. ${LOCKED}.`} className={`${LINE} cursor-pointer truncate text-left text-[#ececee]`}>Message your agent...</button> : <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            disabled={off}
            placeholder={state.paused ? 'Paused. Resume in Settings to message your agent.' : !online ? "You're offline. Your agent needs a connection." : voice.on ? 'Listening...' : 'Message your agent...'}
            aria-label={b ? `Message your agent about ${b.name}` : 'Message your agent'}
            autoComplete="off"
            className={`${LINE} text-fg placeholder:text-[#ececee] placeholder:opacity-100 placeholder-shown:text-ellipsis disabled:placeholder:text-[#ececee]`}
          />}
          <input ref={pick} type="file" className="hidden" aria-label="File for your agent" accept={ACCEPT} onChange={(e) => { void attach(e.target.files?.[0]); e.target.value = ''; }} />
          <button type="button" className="chat-tool" aria-label="Add a file or picture" title="Add a PDF, Word file, picture or text file" {...opens} disabled={off || !!reading} onClick={() => !locked && pick.current?.click()}><ClipIcon size={28} /></button>
          <button type="button" className={`chat-tool ${voice.on ? 'text-purple-text' : ''}`} aria-label={voice.on ? 'Stop listening' : 'Speak your message'} title={voice.on ? 'Stop listening' : 'Speak your message'} aria-pressed={locked ? undefined : voice.on} {...opens} disabled={off} onClick={() => !locked && (voice.on ? voice.stop() : voice.start(text))}><MicIcon size={28} className={voice.on ? 'listening' : ''} /></button>
        </div>
        <button type="submit" className="send" aria-label="Send message" {...opens} disabled={busy || off || !!reading}><SendIcon size={30} /></button>
      </div>
      {locked && ask && (
        <Popover anchor={bar} label={LOCKED} width={360} up onClose={() => { setAsk(false); pressed.current?.focus(); }}>
          <h3>{LOCKED}</h3>
          <Link to="/businesses" className="btn btn-primary mt-4 self-start" onClick={() => setAsk(false)}>See the businesses</Link>
        </Popover>
      )}
      {many && !open && <p className="sr-only">This message goes to your agent for {b?.name}.</p>}
    </form>
  );
}
