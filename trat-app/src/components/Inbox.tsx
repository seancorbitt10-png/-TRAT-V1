import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Bell, BellRing, CircleCheck } from 'lucide-react';
import { useApp } from '../lib/store';

const when = (iso: string) => {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  return h < 24 ? `${h} hr ago` : new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

/** The bell. Opens the inbox where every "your turn" and "all done" notice lives. */
export function InboxBell() {
  const { state, markRead } = useApp();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(() => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission));
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const unread = state.notes.filter((n) => !n.read).length;

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const width = Math.min(380, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12));
    setPos({ top: r.bottom + 8, left });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btn.current?.focus();
      }
    };
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !btn.current?.contains(t)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  const enableAlerts = async () => {
    try {
      setPerm(await Notification.requestPermission());
    } catch {
      setPerm('denied');
    }
  };

  return (
    <>
      <button
        ref={btn}
        className="btn btn-icon btn-quiet relative"
        aria-label={unread ? `Inbox, ${unread} unread` : 'Inbox, nothing unread'}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {unread ? <BellRing size={19} aria-hidden /> : <Bell size={19} aria-hidden />}
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-[var(--accent-solid)] px-1 text-[11px] font-extrabold leading-5 text-[var(--accent-fg)]" aria-hidden>{unread}</span>
        )}
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            role="dialog"
            aria-label="Inbox"
            className="panel fixed z-50 flex max-h-[70vh] flex-col !border-[var(--line-strong)] p-4 shadow-xl"
            style={{ top: pos.top, left: pos.left, width: Math.min(380, window.innerWidth - 24) }}
          >
            <div className="flex items-center justify-between gap-3 px-1 pb-2">
              <h2 className="text-lg">Inbox</h2>
              {unread > 0 && <button className="link text-sm" onClick={() => markRead()}>Mark all read</button>}
            </div>
            <ul className="scroll-thin m-0 flex min-h-0 list-none flex-col gap-2 overflow-y-auto p-0">
              {state.notes.length === 0 && (
                <li className="tile p-4 text-muted">Nothing yet. When the agent needs you, it shows up here.</li>
              )}
              {state.notes.map((n) => (
                <li key={n.id}>
                  <Link
                    to={state.started[n.bizId] ? `/run/${n.bizId}` : '/businesses'}
                    onClick={() => {
                      markRead([n.id]);
                      setOpen(false);
                    }}
                    className="tile flex gap-3 p-3 no-underline"
                    style={n.read ? undefined : { borderColor: 'color-mix(in srgb, var(--plan-pro) 70%, var(--line))' }}
                  >
                    {n.kind === 'complete' ? <CircleCheck size={18} className="mt-0.5 shrink-0 text-pos" aria-hidden /> : <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${n.read ? 'bg-surface-2' : 'bg-[var(--accent-solid)]'}`} aria-hidden />}
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold text-fg">{n.title}</span>
                      <span className="block text-sm text-muted">{n.body}</span>
                      <span className="block text-xs text-faint">{when(n.at)}{n.read ? '' : ' · unread'}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-3 border-t border-line px-1 pt-3 text-xs text-muted">
              {perm === 'default' && (
                <p className="m-0 mb-2">Want a pop-up when a step needs you? <button className="link" onClick={enableAlerts}>Turn on browser alerts</button> (only while this tab is open).</p>
              )}
              {perm === 'granted' && <p className="m-0 mb-2">Browser alerts are on, while this tab is open.</p>}
              {perm === 'denied' && <p className="m-0 mb-2">Browser alerts are blocked in your browser settings.</p>}
              <p className="m-0">Replies and sign-ups also reach you by email once service email is switched on for this site.</p>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
