// The AI desk: the engine behind every open business. A client (a med spa, a roofer, a cleaning company, a body shop,
// a contractor buying leads) sends its incoming leads to the desk. The AI answers each lead within minutes using only
// the client's own facts, alerts the client, and follows up on a schedule until the lead is won, lost or opts out.
// Each open business is one profile here: who the clients are, what a lead is, how follow-ups are timed, and the
// rules the AI keeps for that industry. Pure data and functions, shared by the browser, the server and the tests.
// Erasable TypeScript only.

export interface DeskProfile {
  /** Same id as the business blueprint. */
  id: string;
  /** Who the user sells to, singular, lower case: "med spa". */
  client: string;
  /** What arrives at the desk: "consult request". */
  lead: string;
  /** Google Maps search words the prospect finder offers for this business. */
  searches: string[];
  /** Days after the first reply when each follow-up goes out. Never more than four. */
  followUpDays: number[];
  /** What the first reply is for, in one line, for the AI. */
  goal: string;
  /** Industry rules the AI must keep, on top of the shared ones. */
  rules: string[];
  /** What the user's cold email offers, in one honest paragraph, for the AI that drafts it. */
  pitch: string;
  /** True while a lawyer has to review the business before anyone charges for it. */
  needsLawyer?: string;
}

export const DESK_PROFILES: Record<string, DeskProfile> = {
  'med-spa-replies': {
    id: 'med-spa-replies',
    client: 'med spa',
    lead: 'consult request',
    searches: ['Med spa', 'Medical spa', 'Aesthetics clinic', 'Botox clinic', 'Laser hair removal'],
    followUpDays: [1, 3, 7],
    goal: 'Thank the person, answer simple questions from the spa\'s own details, and invite them to book a consult using the spa\'s booking link or phone number.',
    rules: [
      'Never give medical advice, never say a treatment is right for someone, and never describe results, risks or side effects. Say a licensed provider will answer at the consult.',
      'Never quote a price unless the spa listed it. Never offer discounts or specials the spa did not list.',
      'Never ask for health details, photos, medications or medical history by email. If the person shares any, do not repeat them; say the provider will go over it at the consult.',
      'If the message sounds like a medical emergency or a bad reaction to a treatment, tell them to call 911 or their provider now, and flag it as urgent.',
    ],
    pitch: 'An AI front desk for med spas: every consult request from ads, the website or email gets a friendly reply within minutes, day or night, with the spa\'s booking link, and polite follow-ups until the person books or says no. It never gives medical advice or prices the spa did not list.',
    needsLawyer: 'Med spas are medical practices. A lawyer has to review how the desk handles patient messages, and whether it needs a HIPAA business associate agreement, before anyone charges for it.',
  },
  'commercial-roofing': {
    id: 'commercial-roofing',
    client: 'commercial roofer',
    lead: 'inspection or bid request',
    searches: ['Commercial roofing contractor', 'Commercial roofer', 'Flat roof repair', 'TPO roofing contractor'],
    followUpDays: [3, 7, 14, 30],
    goal: 'Confirm the request, collect the property address, roof type and what is going on, and offer an inspection time or the roofer\'s scheduling link.',
    rules: [
      'Never quote prices, timelines or warranties the roofer did not list. Never say what insurance will cover.',
      'Never promise a crew will arrive at a set time; say the roofer will confirm.',
      'Active leaks or storm damage are urgent: flag them and give the roofer\'s phone number.',
    ],
    pitch: 'An AI that follows up on every commercial roofing inspection and bid with property managers: quick replies to new requests, then steady, polite check-ins on open bids until the manager decides, so fewer jobs go quiet.',
  },
  'commercial-cleaning': {
    id: 'commercial-cleaning',
    client: 'commercial cleaning company',
    lead: 'quote request',
    searches: ['Commercial cleaning service', 'Janitorial service', 'Office cleaning company'],
    followUpDays: [2, 5, 10, 21],
    goal: 'Confirm the request, collect the building type, size, how often they want cleaning and the best time for a walk-through, and offer the company\'s scheduling link or phone number.',
    rules: [
      'Never quote a price or a contract term the company did not list. Say the price comes after the walk-through.',
      'Never claim insurance, bonding or certifications the company did not list.',
    ],
    pitch: 'An AI that answers every commercial cleaning quote request within minutes and follows up after walk-throughs and proposals until the contract is signed or declined, so the owner does not lose bids to slow replies.',
  },
  'commercial-maintenance': {
    id: 'commercial-maintenance',
    client: 'commercial HVAC or plumbing company',
    lead: 'service agreement inquiry or renewal',
    searches: ['Commercial HVAC contractor', 'Commercial plumbing contractor', 'Mechanical contractor', 'Commercial refrigeration repair'],
    followUpDays: [3, 10, 21, 45],
    goal: 'Thank the building contact, answer simple questions about the maintenance agreement from the company\'s own details, and offer a call or site visit to set it up or renew it.',
    rules: [
      'Never quote prices, response times or contract terms the company did not list.',
      'A system that is down, leaking or unsafe is urgent: flag it and give the company\'s service number.',
    ],
    pitch: 'An AI that follows up on maintenance agreements for commercial HVAC and plumbing shops: quick replies to new inquiries, and steady, polite check-ins on the renewals and open proposals the shop sends in, until the building decides.',
  },
  'collision-follow-up': {
    id: 'collision-follow-up',
    client: 'collision or body shop',
    lead: 'repair estimate',
    searches: ['Collision repair shop', 'Auto body shop', 'Body shop'],
    followUpDays: [1, 3, 7],
    goal: 'Thank the driver for the estimate visit or request, answer simple questions from the shop\'s own details, and invite them to schedule the repair.',
    rules: [
      'Never say what insurance will pay, never discuss fault, and never give legal advice. Say the shop can talk them through the claim.',
      'Never quote repair prices or dates the shop did not list.',
      'If someone was hurt or the car is unsafe to drive, tell them to call 911 or a tow first, and flag it as urgent.',
    ],
    pitch: 'An AI that follows up on every collision estimate by email so the driver schedules with the shop instead of drifting to another one, and keeps them updated with polite check-ins.',
  },
  'paid-lead-replies': {
    id: 'paid-lead-replies',
    client: 'home-service contractor',
    lead: 'paid lead (Angi, Thumbtack, Google or similar)',
    searches: ['HVAC contractor', 'Plumber', 'Roofing contractor', 'Electrician', 'Painting contractor', 'Remodeling contractor'],
    followUpDays: [1, 2, 5],
    goal: 'Reply to the homeowner within minutes, confirm what they need and where, and offer the contractor\'s booking link or phone number so they book before the next contractor answers.',
    rules: [
      'Never quote prices or arrival times the contractor did not list.',
      'Answer inside the platform\'s rules: if the lead came through a platform that requires replies inside its own app, only alert the contractor and do not email the homeowner.',
      'Emergencies (no heat in winter, flooding, sparking wires) are urgent: flag them and give the contractor\'s phone number.',
    ],
    pitch: 'An AI desk that answers every paid lead within minutes, before the next contractor does, and follows up until the homeowner books or says no, so leads the contractor already paid for do not go to waste.',
  },
};

export const OPEN_BUSINESSES = Object.keys(DESK_PROFILES);
export const deskProfile = (bizId: string): DeskProfile | undefined => DESK_PROFILES[bizId];

/** The facts a client gives once. The AI may use only these. */
export interface ClientFacts {
  business: string;
  contact: string;
  email: string;
  phone: string;
  website: string;
  area: string;
  services: string;
  hours: string;
  booking: string;
  prices: string;
  notes: string;
  /** Where the owner alerts go. */
  alertEmail: string;
}
export const FACT_FIELDS: { key: keyof ClientFacts; label: string; max: number; required: boolean; hint: string }[] = [
  { key: 'business', label: 'Business name', max: 120, required: true, hint: 'As customers know it' },
  { key: 'contact', label: 'Owner or manager', max: 80, required: true, hint: 'Who signs off' },
  { key: 'email', label: 'Business email', max: 200, required: true, hint: 'Replies to the AI\'s emails come here' },
  { key: 'alertEmail', label: 'Alert email', max: 200, required: true, hint: 'Where new-lead alerts go' },
  { key: 'phone', label: 'Business phone', max: 30, required: true, hint: 'Given to customers for anything urgent' },
  { key: 'website', label: 'Website', max: 200, required: false, hint: 'https://…' },
  { key: 'area', label: 'Area served', max: 200, required: true, hint: 'Towns, ZIP codes or radius' },
  { key: 'services', label: 'Services', max: 1000, required: true, hint: 'What you do and do not do' },
  { key: 'hours', label: 'Hours', max: 200, required: true, hint: 'Mon-Fri 8-5, emergencies 24/7…' },
  { key: 'booking', label: 'How customers book', max: 300, required: true, hint: 'A booking link, or "call us"' },
  { key: 'prices', label: 'Prices the AI may share', max: 600, required: false, hint: 'Leave empty and the AI never gives prices' },
  { key: 'notes', label: 'Anything else the AI should know', max: 1000, required: false, hint: 'Brands, warranties, things to never say' },
];
export const EMAIL_RE = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,190}\.[a-z]{2,24}$/i;
const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '');

/** Cleans what a client or user typed. Returns the facts and which required ones are missing or invalid. */
export function parseFacts(raw: unknown): { facts: ClientFacts; missing: (keyof ClientFacts)[] } {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const facts = Object.fromEntries(FACT_FIELDS.map((f) => [f.key, clip(o[f.key], f.max)])) as unknown as ClientFacts;
  for (const k of ['email', 'alertEmail'] as const) facts[k] = facts[k].toLowerCase();
  if (facts.website && !/^https:\/\/[^\s]+\.[^\s]+$/i.test(facts.website)) facts.website = '';
  const missing = FACT_FIELDS.filter((f) => f.required && !facts[f.key]).map((f) => f.key);
  for (const k of ['email', 'alertEmail'] as const) if (facts[k] && !EMAIL_RE.test(facts[k]) && !missing.includes(k)) missing.push(k);
  return { facts, missing };
}

/** One incoming lead, as the desk stores it. */
export interface LeadIn {
  name: string;
  email: string;
  phone: string;
  message: string;
  source: string;
}
/** Cleans a lead from a form, a webhook or a parsed email. A lead with no way to reach the person or nothing said is rejected. */
export function parseLead(raw: unknown): LeadIn | null {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const email = clip(o.email, 200).toLowerCase();
  const lead = { name: clip(o.name, 80), email: EMAIL_RE.test(email) ? email : '', phone: clip(o.phone, 30).replace(/[^\d+()\-. ]/g, ''), message: typeof o.message === 'string' ? o.message.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, 2000) : '', source: clip(o.source, 60) || 'form' };
  if (!lead.message && !lead.name) return null;
  if (!lead.email && !lead.phone) return null;
  return lead;
}

/** When the next follow-up is due, or null when the schedule is done. `sent` counts follow-ups already sent. */
export function nextFollowUp(profile: DeskProfile, firstReplyAt: string, sent: number): string | null {
  const days = profile.followUpDays.slice(0, 4);
  if (sent >= days.length) return null;
  const t = Date.parse(firstReplyAt);
  if (!Number.isFinite(t)) return null;
  return new Date(t + days[sent] * 86_400_000).toISOString();
}

export type LeadStatus = 'open' | 'booked' | 'won' | 'lost' | 'stopped' | 'opted_out';
export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = { open: 'Open', booked: 'Booked', won: 'Won', lost: 'Lost', stopped: 'Follow-ups stopped', opted_out: 'Unsubscribed' };
/** Follow-ups only go to open leads. Any other status ends them for good. */
export const followsUp = (s: string) => s === 'open';

/** Words in a reply that mean "stop emailing me". Checked before the AI sees anything. */
export const STOP_WORDS = /^\s*(stop|unsubscribe|remove me|opt out|no more emails?)\b/i;

/** A random token for a client's lead address and webhook. 24 bytes, URL-safe. */
export function newToken(): string {
  const b = new Uint8Array(18);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 24);
}
export const TOKEN_RE = /^[a-z0-9]{16,40}$/;
