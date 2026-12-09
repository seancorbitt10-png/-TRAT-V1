import { BadgeCheck, Check, CircleDashed, ExternalLink, FileSearch, Gavel, Hand, KeyRound, Timer } from 'lucide-react';
import type { ApiAccess, Business } from '../types';

const ACCESS: Record<ApiAccess['access'], { label: string; tip: string }> = {
  open: { label: 'Open', tip: 'Works with a normal sign-in or key.' },
  approval: { label: 'Needs approval', tip: 'The platform reviews $TRAT before it works. This can take days or weeks.' },
  restricted: { label: 'Restricted', tip: 'Limited until a review or a paid tier.' },
  none: { label: 'No official way in', tip: 'This step stays manual.' },
};
const WHO = { trat: '$TRAT', you: 'You', both: 'Both' } as const;
const AUTO = { api: 'Automated', partial: 'Partly automated', manual: 'By hand' } as const;
const STRENGTH = {
  data: 'Backed mostly by public data.',
  mixed: 'Some public data, some vendor claims.',
  anecdotal: 'Mostly vendor claims and personal accounts. Treat as a rough guide.',
} as const;
const KIND = { data: 'Data', vendor: 'Vendor claim', anecdote: 'Anecdote' } as const;

function Card({ title, icon, hint, children }: { title: string; icon: React.ReactNode; hint?: string; children: React.ReactNode }) {
  return (
    <section className="glass p-7">
      <h2 className="flex items-center gap-2 text-xl">{icon}{title}</h2>
      {hint && <p className="mt-1 max-w-[62ch] text-muted">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function WorkAndSelling({ b }: { b: Business }) {
  return (
    <Card title="Your time and the ongoing work" icon={<Timer size={19} aria-hidden />} hint={`Expect about ${b.userHoursPerWeek.min}-${b.userHoursPerWeek.max} hours a week from you after setup.`}>
      <p className="m-0 mb-3"><span className="font-bold">Getting customers:</span> <span className="text-muted">{b.selling.summary}</span></p>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {b.ongoing.map((o) => (
          <li key={o.task} className="tile flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
            <span className="min-w-[200px] flex-1 font-semibold">{o.task}{o.note && <span className="ml-2 text-sm font-normal text-muted">{o.note}</span>}</span>
            <span className="text-xs text-muted">{WHO[o.who]} · {AUTO[o.automation]}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function Access({ b }: { b: Business }) {
  return (
    <Card title="Platform access" icon={<KeyRound size={19} aria-hidden />} hint="What $TRAT can automate depends on what each platform allows. Anything without an official way in stays with you.">
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {b.apis.map((a) => (
          <li key={a.platform} className="tile p-4">
            <div className="flex flex-wrap items-center gap-2">
              <a href={a.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 font-bold">{a.platform} <ExternalLink size={13} aria-hidden /></a>
              <span title={ACCESS[a.access].tip} className="rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold text-muted">{ACCESS[a.access].label}</span>
              {a.mcp && <span className="rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold text-muted">MCP available</span>}
            </div>
            <p className="m-0 mt-1.5 text-muted">{a.what}</p>
            {a.gate && <p className="m-0 mt-1 text-sm text-muted"><span className="font-semibold text-fg">Gate:</span> {a.gate}</p>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function Approvals({ b }: { b: Business }) {
  return (
    <Card title="Always asks you first" icon={<Hand size={19} aria-hidden />} hint="These actions wait for your approval, whatever hands-on setting you pick.">
      <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-muted">{b.approvals.map((t) => <li key={t}>{t}</li>)}</ul>
    </Card>
  );
}

export function Rules({ b }: { b: Business }) {
  return (
    <Card title="Rules that apply" icon={<Gavel size={19} aria-hidden />} hint="We list the rules we found. Items marked not yet reviewed have not been checked by a lawyer, and this is not legal advice.">
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {b.compliance.map((c) => (
          <li key={c.rule} className="tile p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">{c.rule}</span>
              <span className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold text-muted">
                {c.verified ? <BadgeCheck size={12} aria-hidden /> : <CircleDashed size={12} aria-hidden />}{c.verified ? 'Checked against the source' : 'Not yet reviewed'}
              </span>
              {c.url && <a href={c.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-sm">Source <ExternalLink size={12} aria-hidden /></a>}
            </div>
            <p className="m-0 mt-1.5 text-muted">{c.how}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function Evidence({ b }: { b: Business }) {
  return (
    <Card title="What this is based on" icon={<FileSearch size={19} aria-hidden />} hint={STRENGTH[b.evidenceStrength]}>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {b.evidence.map((e) => (
          <li key={e.claim} className="tile flex flex-wrap items-start gap-x-4 gap-y-1 p-4">
            <p className="m-0 min-w-[240px] flex-1">{e.claim}</p>
            <div className="flex items-center gap-2 text-sm text-muted">
              <span className="rounded-full border border-line px-2 py-0.5 text-xs font-semibold">{KIND[e.kind]}</span>
              <a href={e.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1">{e.source} <ExternalLink size={12} aria-hidden /></a>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function Milestones({ b, done, started }: { b: Business; done: string[]; started: boolean }) {
  return (
    <Card title="Milestones" icon={<Check size={19} aria-hidden />} hint="Setup and launch milestones tick off as you finish steps. Traction and revenue milestones are measured later and are never assumed.">
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {b.milestones.map((m) => {
          const ok = started && !!m.afterStep && done.includes(m.afterStep);
          return (
            <li key={m.id} className="tile flex flex-wrap items-center gap-x-4 gap-y-1 p-4">
              <span className={`grid size-6 shrink-0 place-items-center rounded-full border ${ok ? 'border-transparent bg-[var(--pos)] text-[var(--bg)]' : 'border-line text-faint'}`} aria-hidden>{ok ? <Check size={14} /> : <CircleDashed size={14} />}</span>
              <div className="min-w-[200px] flex-1"><div className="font-bold">{m.label}<span className="sr-only">{ok ? ' (done)' : ' (not done)'}</span></div><div className="text-sm text-muted">{m.hint}</div></div>
              <span className="text-xs text-muted">{m.typical}</span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
