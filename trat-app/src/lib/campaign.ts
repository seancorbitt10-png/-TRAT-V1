// The cold email a business copy sends: one sequence of three emails, written once with {company} and {city} where the
// recipient's details go, read and approved by the user, then sent to each new company on schedule.
// Pure functions, shared by the browser, the server and the tests. Erasable TypeScript only.
import { FOLLOW_DAYS, honestSubject, OL, type Sender } from './outreach.ts';
import { deskProfile } from './desk.ts';

export interface Campaign {
  subject: string;
  emails: string[];
}
/** How a copy signs its clients: 'ai' = by email and the sign-up page alone, 'call' = a 15-minute call with the user first. */
export type CloseMode = 'ai' | 'call';

export const PLACEHOLDERS = ['{company}', '{city}'] as const;
export const NEW_PER_INBOX_PER_DAY = 10;
export const MAX_INBOXES = 5;
/** Days of warm-up before a new inbox sends its first cold email. */
export const WARMUP_DAYS = 14;

export const US_STATES: Record<string, string> = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'Washington, DC', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };

/** Kinds of company in the prospect list, and which business sells to each. */
export const POOL_CATS = ['roofing', 'cleaning', 'hvac', 'refrigeration', 'plumbing', 'collision', 'medspa', 'electrical', 'painting', 'remodeling', 'flooring'] as const;
export type PoolCat = (typeof POOL_CATS)[number];
export const CATS_FOR: Record<string, PoolCat[]> = {
  'commercial-roofing': ['roofing'],
  'commercial-cleaning': ['cleaning'],
  'commercial-maintenance': ['hvac', 'refrigeration', 'plumbing'],
  'collision-follow-up': ['collision'],
  'med-spa-replies': ['medspa'],
  'paid-lead-replies': ['hvac', 'plumbing', 'roofing', 'electrical', 'painting', 'remodeling', 'flooring'],
};

/** "Atlanta, Marietta 30188" -> ['atlanta', 'marietta', '30188']; empty means the whole state. */
export const parsePlaces = (s: string): string[] => [...new Set(s.split(/[,;\n]+/).map((x) => x.trim().toLowerCase().replace(/\s+/g, ' ')).filter((x) => /^[a-z0-9 .'-]{2,60}$/.test(x)))].slice(0, 25);

const CORE: Record<string, { subject: string; pain: string; offer: string }> = {
  'commercial-roofing': { subject: 'Following up on roof bids at {company}', pain: 'Commercial roof bids often sit with a property manager for weeks, and checking in on every one takes time a roofing crew rarely has.', offer: 'I run an AI assistant that answers new inspection and bid requests within minutes and checks in politely on open bids until the manager decides.' },
  'commercial-maintenance': { subject: 'Maintenance agreements at {company}', pain: 'Maintenance agreements are easy to lose track of: a renewal date passes, or a proposal goes quiet.', offer: 'I run an AI assistant that answers service agreement inquiries within minutes, reminds customers before a renewal and checks in on open proposals.' },
  'commercial-cleaning': { subject: 'Quote requests at {company}', pain: 'When a building manager asks for cleaning quotes, they usually ask a few companies at once.', offer: 'I run an AI assistant that answers every quote request within minutes and follows up after walk-throughs and proposals until there is a yes or a no.' },
  'collision-follow-up': { subject: 'Estimates that go quiet at {company}', pain: 'Drivers often collect more than one estimate, and most shops are too busy to check in with each of them afterward.', offer: 'I run an AI assistant that emails each driver after an estimate, answers simple questions from your own details and invites them to schedule.' },
  'med-spa-replies': { subject: 'Consult requests at {company}', pain: 'Consult requests tend to arrive in the evening and on weekends, when the front desk is closed.', offer: 'I run an AI front desk that answers consult requests within minutes with your booking link and follows up politely. It never gives medical advice.' },
  'paid-lead-replies': { subject: 'Paid leads at {company}', pain: 'A lead from Angi, Google or Thumbtack usually goes to several contractors at the same time.', offer: 'I run an AI assistant that answers each paid lead within minutes, day or night, and follows up until the homeowner books or says no.' },
};

/** A plain, honest sequence that works with no AI key. The user can edit it or have the AI rewrite it. */
export function defaultCampaign(bizId: string, mode: CloseMode, s: Pick<Sender, 'booking' | 'signup'>): Campaign {
  const c = CORE[bizId] ?? CORE['paid-lead-replies'];
  const next = mode === 'call'
    ? s.booking ? `If it could help, pick a time for a 15-minute call here: ${s.booking}` : 'If it could help, reply with a good time for a 15-minute call.'
    : s.signup ? `Everything it does, the price and the sign-up are on one page: ${s.signup}\nYou can also just reply with any question.` : 'If it could help, reply with any question and I will send the details and the price.';
  return {
    subject: c.subject,
    emails: [
      `Hi there,\n\n${c.pain}\n\n${c.offer} It uses only the facts you give it, and you see every message.\n\nI am writing to a few companies around {city}. ${next}`,
      `Hi again,\n\nA short follow-up to my note about {company}. ${c.offer}\n\n${next}`,
      `Hi,\n\nThis is my last note, so I will not keep writing. If it is ever useful at {company}, you can reach me by replying here.\n\n${next}`,
    ],
  };
}

const clean = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, n) : '');
/** Claims a cold email must never make. Matched before a sequence can be approved. */
const PROMISES = /\b(guarantee[ds]?|risk[- ]free|double your|triple your|10x|make (?:you )?\$|earn \$|we (?:called|visited|noticed your reviews))/i;

/** Checks a sequence before it can be approved. Returns the clean one, or what is wrong in plain words. */
export function checkCampaign(raw: unknown, links: string[]): Campaign | string {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const subject = honestSubject(typeof o.subject === 'string' ? o.subject : '');
  const emails = (Array.isArray(o.emails) ? o.emails : []).slice(0, FOLLOW_DAYS.length).map((e) => clean(e, OL.body));
  if (subject.length < 4) return 'The subject line is missing.';
  if (emails.length !== FOLLOW_DAYS.length || emails.some((e) => e.length < 40)) return 'All three emails need some text.';
  const all = [subject, ...emails].join('\n');
  const odd = (all.match(/\{[^}\n]{0,40}\}|\[[^\]\n]{1,40}\]/g) ?? []).filter((x) => !PLACEHOLDERS.includes(x as never));
  if (odd.length) return `Fill in or remove ${odd[0]}. Only {company} and {city} are filled in for you.`;
  if (PROMISES.test(all)) return `Take out "${PROMISES.exec(all)![0]}". These emails can't promise results or claim things that didn't happen.`;
  const ok = links.filter(Boolean);
  for (const u of all.match(/\b(?:https?:\/\/|www\.)[^\s<>()]+/gi) ?? []) {
    const bare = u.replace(/[.,!?)]+$/, '');
    if (!ok.some((l) => bare === l || bare === l.replace(/\/$/, ''))) return `Remove the link ${bare}. Only your own booking and sign-up links can be in these emails.`;
  }
  return { subject, emails };
}

const fill = (t: string, to: { company: string; city: string }) =>
  t
    .replace(/\{company\}/g, to.company.replace(/[{}\r\n]/g, ' ').trim().slice(0, 80) || 'your company')
    .replace(/\{city\}/g, to.city.replace(/[{}\r\n]/g, ' ').trim().slice(0, 60) || 'your area');
/** The three emails for one company. */
export const renderCampaign = (c: Campaign, to: { company: string; city: string }): Campaign => ({ subject: fill(c.subject, to).slice(0, OL.subject), emails: c.emails.map((e) => fill(e, to)) });

export const COMMON_PRICES: Record<string, number> = { 'commercial-roofing': 249, 'commercial-maintenance': 249, 'commercial-cleaning': 199, 'collision-follow-up': 249, 'med-spa-replies': 299, 'paid-lead-replies': 249 };
/** Plain check that a copy's profile and mode are known. */
export const knownBusiness = (bizId: string) => !!deskProfile(bizId);
