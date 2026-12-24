// The few pieces every page is built from. See DESIGN.md.
import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, TriangleAlert } from 'lucide-react';
import type { Instance } from '../lib/instances';

export function PageHead({ title, children, aside }: { title: ReactNode; children?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-2">
      <div className="min-w-0">
        <h1>{title}</h1>
        {children && <div className="mt-2 max-w-[62ch] text-[16.5px] text-muted">{children}</div>}
      </div>
      {aside}
    </header>
  );
}

export function Panel({ title, hint, aside, children, className = '', id }: { title?: ReactNode; hint?: ReactNode; aside?: ReactNode; children?: ReactNode; className?: string; id?: string }) {
  const h = useId();
  return (
    <section id={id} className={`panel p-5 sm:p-6 ${className}`} aria-labelledby={title ? h : undefined}>
      {(title || aside) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 id={h}>{title}</h2>}
            {hint && <p className="m-0 mt-1 max-w-[62ch] text-muted">{hint}</p>}
          </div>
          {aside}
        </div>
      )}
      {children && <div className={title || aside ? 'mt-4' : ''}>{children}</div>}
    </section>
  );
}

/** Nothing here yet: says why, and what to do about it. */
export function Empty({ title, children, to, action, onAction }: { title: string; children?: ReactNode; to?: string; action?: string; onAction?: () => void }) {
  return (
    <div className="tile border-dashed px-5 py-8 text-center" role="status">
      <p className="m-0 text-[17px] font-bold">{title}</p>
      {children && <p className="mx-auto m-0 mt-1 max-w-[52ch] text-muted">{children}</p>}
      {action && (to ? <Link to={to} className="btn btn-primary mt-4">{action}</Link> : <button className="btn btn-primary mt-4" onClick={onAction}>{action}</button>)}
    </div>
  );
}

/** Something is wrong, switched off or needs care. Says what it means and what happens instead. */
export function Notice({ tone = 'plain', children, title }: { tone?: 'plain' | 'warn' | 'bad'; title?: string; children: ReactNode }) {
  return (
    <div role={tone === 'bad' ? 'alert' : 'note'} className="flex items-start gap-3 rounded-lg border px-4 py-3" style={{ borderColor: tone === 'bad' ? 'var(--neg)' : tone === 'warn' ? 'var(--plan-pro)' : 'var(--line-strong)' }}>
      {tone !== 'plain' && <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden style={{ color: tone === 'bad' ? 'var(--neg)' : 'var(--plan-pro)' }} />}
      <div className="min-w-0">{title && <strong className="block">{title}</strong>}{children}</div>
    </div>
  );
}

export function Loading({ label = 'Loading', rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-3">
      <span className="sr-only">{label}…</span>
      {Array.from({ length: rows }, (_, i) => <span key={i} className="skeleton block h-14" style={{ width: `${100 - i * 9}%` }} />)}
    </div>
  );
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className="relative h-[30px] w-[54px] shrink-0 cursor-pointer rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50" style={{ background: on ? 'var(--fg)' : 'transparent', borderColor: on ? 'var(--fg)' : 'var(--line-strong)' }}>
      <span className="absolute top-[4px] grid size-5 place-items-center rounded-full transition-all" style={{ left: on ? 28 : 4, background: on ? 'var(--accent-solid)' : 'var(--fg)' }}>{on && <Check size={13} strokeWidth={3} style={{ color: 'var(--accent-fg)' }} aria-hidden />}</span>
    </button>
  );
}

/** A setting with its switch: the words on the left say what turning it on does. */
export function SwitchRow({ title, children, ...sw }: { title: string; children?: ReactNode; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-6 py-4">
      <div className="min-w-0"><div className="font-bold">{title}</div>{children && <div className="max-w-[58ch] text-muted">{children}</div>}</div>
      <Switch label={title} {...sw} />
    </div>
  );
}

export function Label({ text, hint, children, className = '' }: { text: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[15px] font-bold">{text}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}
    </label>
  );
}

/** Which business a page is about, when someone runs more than one. */
export function CopyPicker({ copies, active, onPick }: { copies: [string, Instance][]; active: string; onPick: (id: string) => void }) {
  if (copies.length < 2) return null;
  return (
    <label className="flex w-full items-center gap-3 sm:w-auto">
      <span className="shrink-0 text-sm font-bold">Business</span>
      <select className="field min-w-0 flex-1 sm:min-w-[260px]" value={active} onChange={(e) => onPick(e.target.value)}>
        {copies.map(([id, i]) => <option key={id} value={id}>{i.name}{i.niche ? ` (${i.niche})` : ''}</option>)}
      </select>
    </label>
  );
}

export const day = (iso: string | number | null | undefined) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
export const dayTime = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
/** Place names are stored in lower case; show them the way people write them. */
export const titled = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
export async function copyText(text: string, done: (m: string) => void) {
  try {
    await navigator.clipboard.writeText(text);
    done('Copied.');
  } catch {
    done('Your browser did not allow copying. Select the text and copy it by hand.');
  }
}
