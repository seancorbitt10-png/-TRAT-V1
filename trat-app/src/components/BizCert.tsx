import { Link } from 'react-router-dom';
import type { Business } from '../types';
import { DESK_PROFILES } from '../lib/desk';
import { businessFee } from '../lib/pricing';
import { iconFor } from './icons';

/** One business on offer: who it serves and what it costs to run, on the same small pane as the cards on the dashboard.
 *  The whole box is one link. The button in it is only drawn, so a screen reader and the Tab key meet each box once. */
export function BizCert({ b, running = 0, to }: { b: Business; running?: number; to?: string }) {
  const Icon = iconFor(b.icon);
  const fee = businessFee(b.id);
  const held = !!DESK_PROFILES[b.id]?.needsLawyer;
  return (
    <Link to={to ?? `/businesses/${b.id}`} className="card biz-card flex min-h-[214px] flex-col p-6 no-underline">
      <div className="flex items-start gap-4">
        <Icon size={32} strokeWidth={1.9} aria-hidden className="mt-0.5 flex-none" />
        <h3 className="text-[21px] leading-tight">{b.name}</h3>
      </div>
      <p className="m-0 mt-3 text-muted">{shortFor(b)}</p>
      <div className="mt-auto flex items-end justify-between gap-3 pt-5">
        {fee !== null && <p className="m-0"><span className="num text-[27px] leading-none">${fee}</span> <span className="text-muted">a month</span></p>}
        {held ? <span className="tag">In legal review</span> : running > 0 ? <span className="tag tag-pos">{running === 1 ? 'You run this' : `You run ${running}`}</span> : null}
      </div>
      <span className="btn btn-primary mt-5 w-full">See details</span>
    </Link>
  );
}
const SHORT: Record<string, string> = {
  'commercial-roofing': 'Answers inspection requests and keeps checking in on open bids with property managers.',
  'commercial-cleaning': 'Answers quote requests and follows up until the cleaning contract is signed or declined.',
  'commercial-maintenance': 'Follows up on service agreements for commercial HVAC and plumbing companies.',
  'collision-follow-up': 'Follows up on repair estimates so the driver books with the body shop.',
  'med-spa-replies': 'Answers consult requests for med spas, day or night, with the booking link.',
  'paid-lead-replies': 'Answers the leads that contractors buy from Angi, Thumbtack and Google.',
};
export const shortFor = (b: Business) => SHORT[b.id] ?? b.tagline;

/** One or two words for a small card: "Roofing", and "Roofing 2" for a second copy. A name the person chose stays as it is. */
const NAME: Record<string, string> = { 'commercial-roofing': 'Roofing', 'commercial-cleaning': 'Cleaning', 'commercial-maintenance': 'Maintenance', 'collision-follow-up': 'Collision', 'med-spa-replies': 'Med spa', 'paid-lead-replies': 'Paid leads' };
export function cardName(b: Business | undefined, name?: string): string {
  if (!b) return name ?? '';
  const full = name ?? b.name;
  return NAME[b.id] && full.startsWith(b.name) ? NAME[b.id] + full.slice(b.name.length) : full;
}
