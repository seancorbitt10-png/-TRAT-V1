// The few pieces every page is built from. See DESIGN.md.
import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, TriangleAlert } from 'lucide-react';
import { HeadTools } from './HeadTools';
import type { Instance } from '../lib/instances';

/** The heading of a page, on its own pane, with the bell and the date at the right as on the dashboard. */
export function PageHead({ title, children, aside, back }: { title: ReactNode; children?: ReactNode; aside?: ReactNode; back?: { to: string; label: string } }) {
  return (
    <header className="panel flex min-h-0 flex-wrap items-start justify-between gap-x-8 gap-y-5 px-5 py-5 sm:px-6 lg:min-h-[123px] lg:pb-[20px] lg:pt-[27px] lg:pl-[22px] lg:pr-[31px]">
      <div className="flex min-w-0 lg:min-h-[54px] flex-1 basis-[300px] flex-col justify-center">
        {back && <Link to={back.to} className="mb-2 inline-flex w-fit items-center gap-2 font-semibold text-muted no-underline hover:text-fg"><ArrowLeft size={18} aria-hidden /> {back.label}</Link>}
        <h1 className="lg:pt-[10px]">{title}</h1>
        {children && <div className="mt-2.5 max-w-[70ch] text-[17.5px] text-muted">{children}</div>}
      </div>
      <div className={`flex flex-col items-end gap-4 ${aside ? 'max-lg:w-full' : 'max-lg:hidden'}`}><HeadTools />{aside}</div>
    </header>
  );
}

export function Panel({ title, hint, aside, children, className = '', id }: { title?: ReactNode; hint?: ReactNode; aside?: ReactNode; children?: ReactNode; className?: string; id?: string }) {
  const h = useId();
  return (
    <section id={id} className={`panel p-5 sm:p-7 ${className}`} aria-labelledby={title ? h : undefined}>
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
      <p className="m-0 text-[19px] font-bold">{title}</p>
      {children && <p className="mx-auto m-0 mt-1 max-w-[52ch] text-muted">{children}</p>}
      {action && (to ? <Link to={to} className="btn btn-primary mt-4">{action}</Link> : <button className="btn btn-primary mt-4" onClick={onAction}>{action}</button>)}
    </div>
  );
}

/** Something is wrong, switched off or needs care. Says what it means and what happens instead. */
export function Notice({ tone = 'plain', children, title }: { tone?: 'plain' | 'warn' | 'bad'; title?: string; children: ReactNode }) {
  return (
    <div role={tone === 'bad' ? 'alert' : 'note'} className="flex items-start gap-3 rounded-[18px] border bg-[#060607] px-5 py-3.5" style={{ borderColor: tone === 'bad' ? 'var(--neg)' : tone === 'warn' ? 'var(--purple)' : 'var(--line-strong)' }}>
      {tone !== 'plain' && <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden style={{ color: tone === 'bad' ? 'var(--neg)' : 'var(--purple-text)' }} />}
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
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className="relative h-[30px] w-[54px] shrink-0 cursor-pointer rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50" style={{ background: on ? 'var(--accent-solid)' : '#0a0a0b', borderColor: on ? '#8a3ff2' : '#7a7a7e' }}>
      <span className="absolute top-[4px] grid size-5 place-items-center rounded-full transition-all" style={{ left: on ? 28 : 4, background: on ? '#fff' : '#d0d0d4' }}>{on && <Check size={13} strokeWidth={3.4} style={{ color: 'var(--accent-solid)' }} aria-hidden />}</span>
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
      <span className="mb-1.5 block text-[16px] font-semibold">{text}</span>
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
