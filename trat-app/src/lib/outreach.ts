// Cold email to shops: the shared rules for the app and the server. Pure functions, erasable TypeScript.
// The AI drafts three short emails; the operator reads and edits them; each one goes out only on the operator's click.
// US email law (CAN-SPAM) needs an honest sender, the sender's postal address and a working way to unsubscribe in
// every commercial email, so the footer below is added by code, not by the AI, and sending refuses without an address.

/** Days after the first email when each email is due. */
export const FOLLOW_DAYS = [0, 3, 7] as const;
export const STEP_LABEL = ['First email', 'Follow-up', 'Last note'] as const;
export const OL = { subject: 120, body: 3000, name: 80, company: 120, address: 300, email: 200, link: 300 } as const;

export interface Sender {
  /** Your name, as the shop will see it. */
  name: string;
  /** Your business name. */
  company: string;
  /** A real postal address: street address, PO box or registered private mailbox. Required by law. */
  address: string;
  /** Where replies should go. */
  replyTo: string;
  /** Your booking link for the 15-minute call. Optional. */
  booking: string;
  /** Your own Stripe payment link, sent to prospects who are ready to start. Optional. */
  payment: string;
  /** The sign-up form link for new clients ($TRAT makes it). Optional. */
  signup: string;
}
export const emptySender = (): Sender => ({ name: '', company: '', address: '', replyTo: '', booking: '', payment: '', signup: '' });

export type StopReason = 'replied' | 'booked' | 'no' | 'unsubscribed';
export const STOP_LABEL: Record<StopReason, string> = { replied: 'They replied', booked: 'Call booked', no: 'Not interested', unsubscribed: 'Unsubscribed' };

export interface Outreach {
  subject: string;
  emails: string[];
  /** When each email went out, as an ISO date, or '' if not yet. */
  sent: string[];
  stop?: StopReason;
  /** When the operator approved the sequence for $TRAT to send on schedule (ISO). */
  queued?: string;
}

const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, n) : '');
export const EMAIL_RE = /^[^\s@<>(),;:"]{1,64}@[^\s@<>(),;:"]{1,180}\.[a-z]{2,24}$/i;

/** Only https links count as a booking link. */
export function safeLink(v: unknown): string {
  const s = clip(v, OL.link);
  if (!s) return '';
  try {
    const u = new URL(/^[a-z]+:/i.test(s) ? s : 'https://' + s);
    return u.protocol === 'https:' && u.hostname.includes('.') ? u.toString() : '';
  } catch {
    return '';
  }
}

export function cleanSender(raw: unknown): Sender {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const replyTo = clip(o.replyTo, OL.email);
  return {
    name: clip(o.name, OL.name),
    company: clip(o.company, OL.company),
    address: clip(o.address, OL.address).replace(/\s*\n\s*/g, ', '),
    replyTo: EMAIL_RE.test(replyTo) ? replyTo : '',
    booking: safeLink(o.booking),
    payment: safeLink(o.payment),
    signup: safeLink(o.signup),
  };
}

/** A postal address has a number in it and is long enough to be real. It is a check for typos, not proof. */
export const looksLikeAddress = (a: string) => a.trim().length >= 10 && /\d/.test(a);

/** What is still missing before an email can go out, in plain words. */
export function senderMissing(s: Sender): string[] {
  const out: string[] = [];
  if (!s.name) out.push('your name');
  if (!s.company) out.push('your business name');
  if (!looksLikeAddress(s.address)) out.push('your mailing address');
  if (!s.replyTo) out.push('a reply-to email');
  return out;
}

/**
 * The lines every email ends with. With a link, the shop can unsubscribe in one click; without one (an email you copy
 * and send yourself) they unsubscribe by replying, which the law also accepts as long as you honor it.
 */
export function footer(s: Sender, unsubUrl?: string): string {
  const who = [s.name, s.company].filter(Boolean).join(', ');
  return [
    '--',
    who,
    s.address,
    `This is a business offer from ${s.company || 'me'}.`,
    unsubUrl ? `To stop these emails: ${unsubUrl}` : 'To stop these emails, reply with the word unsubscribe and I will not write again.',
  ].filter(Boolean).join('\n');
}

/** A subject must not pretend to be a reply or a forward. */
export const honestSubject = (s: string) => clip(s, OL.subject).replace(/^((re|fw|fwd)\s*:\s*)+/i, '').trim();

/** Removes any link that is not the operator's own booking link, so the AI cannot slip in a made-up address. */
export function keepOnlyBooking(text: string, booking: string): string {
  return text.replace(/\b(?:https?:\/\/|www\.)[^\s<>()]+/gi, (m) => {
    const bare = m.replace(/[.,!?)]+$/, '');
    return booking && (bare === booking || bare + '/' === booking || bare === booking.replace(/\/$/, '')) ? m : '[link removed]';
  });
}

/** Reads the AI's JSON answer into a subject and three emails. Returns null when it is not usable. */
export function parseDrafts(text: string, booking = ''): { subject: string; emails: string[] } | null {
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  let j: unknown;
  try {
    j = JSON.parse(text.slice(a, b + 1));
  } catch {
    return null;
  }
  const o = j as { subject?: unknown; emails?: unknown };
  const subject = honestSubject(typeof o.subject === 'string' ? o.subject : '');
  const emails = (Array.isArray(o.emails) ? o.emails : []).slice(0, FOLLOW_DAYS.length).map((e) => keepOnlyBooking(clip(e, OL.body), booking));
  if (!subject || emails.length !== FOLLOW_DAYS.length || emails.some((e) => e.length < 20)) return null;
  return { subject, emails };
}

export function cleanOutreach(raw: unknown): Outreach | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const emails = (Array.isArray(o.emails) ? o.emails : []).slice(0, FOLLOW_DAYS.length).map((e) => clip(e, OL.body));
  while (emails.length < FOLLOW_DAYS.length) emails.push('');
  const sent = (Array.isArray(o.sent) ? o.sent : []).slice(0, FOLLOW_DAYS.length).map((e) => clip(e, 40));
  while (sent.length < FOLLOW_DAYS.length) sent.push('');
  const stop = typeof o.stop === 'string' && o.stop in STOP_LABEL ? (o.stop as StopReason) : undefined;
  const queued = clip(o.queued, 40);
  return { subject: honestSubject(typeof o.subject === 'string' ? o.subject : ''), emails, sent, ...(stop ? { stop } : {}), ...(queued ? { queued } : {}) };
}

const DAY = 86_400_000;
/**
 * The next email to send, and from when. Emails go in order; a follow-up is due a set number of days after the
 * first. Nothing is next once the sequence is stopped or all three are sent.
 */
export function nextStep(o: Outreach | undefined, now: number): { step: number; dueAt: number; due: boolean } | null {
  if (!o || o.stop) return null;
  const step = o.sent.findIndex((s) => !s);
  if (step < 0) return null;
  if (step === 0) return { step: 0, dueAt: now, due: true };
  const first = Date.parse(o.sent[0]);
  const prev = Date.parse(o.sent[step - 1]);
  if (!Number.isFinite(first) || !Number.isFinite(prev)) return { step, dueAt: now, due: true };
  const dueAt = Math.max(first + FOLLOW_DAYS[step] * DAY, prev + DAY);
  return { step, dueAt, due: now >= dueAt };
}

/** The same one-way hash on both sides, so an unsubscribe can be matched without keeping the address. */
export async function emailHash(email: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('trat-email:' + email.trim().toLowerCase()));
  return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, '0')).join('');
}
