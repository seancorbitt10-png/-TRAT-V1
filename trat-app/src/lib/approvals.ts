import type { Tier } from './store';

export interface ApprovalType {
  id: string;
  label: string;
  hint: string;
  /** locked = can never be set to auto, because a mistake is public, costs money, or breaks a platform rule. */
  locked: boolean;
}

export const APPROVAL_TYPES: ApprovalType[] = [
  { id: 'public', label: 'Anything posted in public', hint: 'Reviews replies, social posts, listings, videos. Platforms penalize unreviewed AI output and these are visible to everyone.', locked: true },
  { id: 'customers', label: 'Messages to your customers', hint: 'Texts, emails and chat replies sent in your name. Opt-out and consent rules apply.', locked: true },
  { id: 'spend', label: 'Spending money', hint: 'Anything that costs money beyond your plan. Never above your spend cap.', locked: true },
  { id: 'prices', label: 'Changing prices or offers', hint: 'Price changes affect your customers directly.', locked: true },
  { id: 'drafts', label: 'Writing drafts and plans', hint: 'Drafts you review later. Nothing is sent or published.', locked: false },
  { id: 'reads', label: 'Reading your numbers', hint: 'Read-only access to sales and views through the permissions you granted.', locked: false },
];

export const tierOf = (tiers: Record<string, Tier>, t: ApprovalType): Tier => (t.locked ? 'ask' : tiers[t.id] ?? 'auto');
