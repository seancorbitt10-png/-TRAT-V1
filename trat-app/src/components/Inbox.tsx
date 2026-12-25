import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck } from 'lucide-react';
import { useApp } from '../lib/store';
import { useDesk } from '../lib/deskctx';
import { todos } from '../lib/todo';
import { BellIcon } from './glyphs';
import { Popover } from './Popover';

const when = (iso: string) => {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  return h < 24 ? `${h} hr ago` : new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

/** What waits for the person, most pressing first. Shared by the bell, the dashboard and the Businesses page. */
export function useTodos() {
  const { state } = useApp();
  const { desk, connect, leads } = useDesk();
  return todos(state.started, state.work, desk, connect, leads);
}

/** The bell: everything that needs the person, then what the agent finished. */
export function InboxBell({ small = false }: { small?: boolean }) {
  const { state, markRead } = useApp();
  const { desk, state: at } = useDesk();
  const list = useTodos();
  const [open, setOpen] = useState(false);
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(() => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission));
  const btn = useRef<HTMLButtonElement>(null);
  const unread = state.notes.filter((n) => !n.read).length;
  const count = list.length + unread;

  const enableAlerts = async () => {
    try {
      setPerm(await Notification.requestPermission());
    } catch {
      setPerm('denied');
    }
  };
  const failed = !desk && at === 'error';

  return (
    <>
      <button ref={btn} className={`pill relative grid flex-none place-items-center ${small ? 'size-[46px]' : 'h-[54px] w-14'}`} aria-label={count ? `Inbox, ${count} waiting for you` : 'Inbox, nothing waiting'} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        <BellIcon size={small ? 23 : 27} />
        {count > 0 && <span className="absolute -right-1 -top-1 grid h-[22px] min-w-[22px] place-items-center rounded-full border border-[#8a3ff2] bg-[var(--accent-solid)] px-1 text-[12.5px] font-bold leading-none tabular" aria-hidden>{count}</span>}
      </button>
      {open && (
        <Popover anchor={btn} label="Inbox" width={420} onClose={() => setOpen(false)}>
          <h2 className="!text-[23px]">Needs you</h2>
          {list.length === 0 ? (
            <p className="m-0 mt-1.5 text-muted">{failed ? "I couldn't check this just now." : 'Nothing right now. Anything that needs you shows up here.'}</p>
          ) : (
            <ul className="rule m-0 mt-1 list-none p-0">
              {list.map((t, i) => (
                <li key={t.id} className="flex items-center gap-4 py-3">
                  <span className="min-w-0 flex-1"><span className="block font-semibold leading-snug">{t.title}</span>{t.about && <span className="block text-[15px] text-muted">{t.about}</span>}</span>
                  <Link to={t.to} onClick={() => setOpen(false)} className={`btn shrink-0 !min-h-[42px] !px-4 ${i === 0 ? 'btn-primary' : ''}`}>{t.action}</Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-line pt-4">
            <h2 className="!text-[23px]">From your agent</h2>
            {unread > 0 && <button className="link text-[15px]" onClick={() => markRead()}>Mark all read</button>}
          </div>
          {state.notes.length === 0 ? <p className="m-0 mt-1.5 text-muted">Nothing yet.</p> : (
            <ul className="rule m-0 mt-1 list-none p-0">
              {state.notes.slice(0, 30).map((n) => (
                <li key={n.id}>
                  <Link to={state.started[n.bizId] ? `/run/${n.bizId}` : '/businesses'} onClick={() => { markRead([n.id]); setOpen(false); }} className="flex gap-3 py-3 no-underline">
                    {n.kind === 'complete' ? <CircleCheck size={19} className="mt-0.5 shrink-0 text-purple-text" aria-hidden /> : <span className={`mt-2 size-2.5 shrink-0 rounded-full ${n.read ? 'bg-surface-2' : 'bg-[var(--chart)]'}`} aria-hidden />}
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-snug">{n.title}</span>
                      <span className="block text-[15px] text-muted">{n.body}</span>
                      <span className="block text-sm text-faint">{when(n.at)}{n.read ? '' : ', unread'}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {perm !== 'unsupported' && (
            <p className="m-0 mt-3 border-t border-line pt-3 text-[15px] text-muted">
              {perm === 'default' ? <>Want a pop-up when something needs you? <button className="link" onClick={enableAlerts}>Turn on browser alerts</button>. They work while this tab is open.</> : perm === 'granted' ? 'Browser alerts are on while this tab is open.' : 'Browser alerts are blocked in your browser settings.'}
            </p>
          )}
        </Popover>
      )}
    </>
  );
}
