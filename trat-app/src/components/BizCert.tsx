import { Link } from 'react-router-dom';
import type { Business } from '../types';
import { DESK_PROFILES } from '../lib/desk';
import { businessFee } from '../lib/pricing';
import { iconFor } from './icons';
import { Rosette } from './Rosette';

/** One business as a certificate: its own engraving, who it serves and what it costs to run. */
export function BizCert({ b, running = 0, to }: { b: Business; running?: number; to?: string }) {
  const Icon = iconFor(b.icon);
  const fee = businessFee(b.id);
  const held = !!DESK_PROFILES[b.id]?.needsLawyer;
  return (
    <Link to={to ?? `/businesses/${b.id}`} className="cert biz-card group flex min-h-[268px] flex-col no-underline">
      <Rosette seed={b.id} className="absolute -right-16 -top-16 w-60 max-w-none" />
      <div className="relative z-[1] flex flex-1 flex-col p-6">
        <Icon size={24} aria-hidden />
        <h3 className="mt-5 text-[21px] leading-tight">{b.name}</h3>
        <p className="m-0 mt-1.5 text-muted">{shortFor(b)}</p>
        <div className="mt-auto flex items-end justify-between gap-3 pt-6">
          {fee !== null && <p className="m-0"><span className="num text-[26px] leading-none">${fee}</span> <span className="text-muted">a month</span></p>}
          {held ? <span className="tag">In legal review</span> : running > 0 ? <span className="tag tag-pos">{running === 1 ? 'You run this' : `You run ${running}`}</span> : null}
        </div>
      </div>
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
