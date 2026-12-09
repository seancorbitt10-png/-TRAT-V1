import { CheckCircle2, CircleDashed, FlaskConical, Radio } from 'lucide-react';
import type { Business, PlanId } from '../types';
import { PLAN_LABEL } from '../types';

export function PlanBadge({ plan }: { plan: PlanId }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 h-6 text-xs font-bold"
      style={{
        color: `var(--plan-${plan})`,
        background: `color-mix(in srgb, var(--plan-${plan}) 14%, transparent)`,
        border: `1px solid color-mix(in srgb, var(--plan-${plan}) 40%, transparent)`,
      }}
    >
      <span className="size-1.5 rounded-full" style={{ background: `var(--plan-${plan})` }} />
      {PLAN_LABEL[plan]}
    </span>
  );
}

const STATUS = {
  planned: { label: 'Planned', Icon: CircleDashed, tip: 'The blueprint is written from research. No person has run it end to end yet.' },
  'in-testing': { label: 'In testing', Icon: FlaskConical, tip: 'We are running this business right now.' },
  'setup-tested': { label: 'Setup-tested', Icon: CheckCircle2, tip: 'A person finished the full setup using the blueprint. This says nothing about earnings.' },
} as const;

export function StatusBadges({ b }: { b: Business }) {
  const s = STATUS[b.status];
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      <span title={s.tip} className="inline-flex items-center gap-1.5 rounded-full px-2.5 h-6 text-xs font-semibold text-muted border border-line">
        <s.Icon size={13} aria-hidden /> {s.label}
      </span>
      {b.demandSignal && (
        <span
          title="During a test, something showed real interest: views, clicks, signups or a sale. An early sign, not proof."
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 h-6 text-xs font-semibold text-pos border"
          style={{ borderColor: 'color-mix(in srgb, var(--pos) 45%, transparent)' }}
        >
          <Radio size={13} aria-hidden /> Demand signal
        </span>
      )}
    </span>
  );
}
