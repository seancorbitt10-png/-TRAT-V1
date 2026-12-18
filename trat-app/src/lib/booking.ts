// Booking the 15-minute call: an operator's open times, turned into slots. Shared by the app and the server.
// Pure functions, erasable TypeScript. Time zones use the platform's Intl data, so no library is needed.

export const SLOT_MIN = 15;
export const BL = { name: 80, note: 500, business: 120, phone: 30, email: 200, horizonDays: 14 } as const;
export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface BookingPage {
  /** The end of the public link: hellostrat.com/#/book/<slug>. */
  slug: string;
  /** The name shop owners see, e.g. "Sean Corbitt". */
  name: string;
  /** IANA time zone, e.g. America/New_York. */
  tz: string;
  /** Days of the week with open times, 0 = Sunday. */
  days: number[];
  /** Open from and to, in minutes after midnight, in tz. */
  start: number;
  end: number;
  /** Shortest notice, in hours. */
  notice: number;
  enabled: boolean;
}

export const defaultPage = (tz = 'America/New_York'): BookingPage => ({ slug: '', name: '', tz, days: [1, 2, 3, 4, 5], start: 9 * 60, end: 17 * 60, notice: 12, enabled: false });

const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '');
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const RESERVED = new Set(['admin', 'api', 'book', 'booking', 'strat', 'trat', 'hellostrat', 'support', 'help', 'login', 'settings']);

export function validTz(tz: string): boolean {
  if (!tz || tz.length > 60) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Checks a page from the app. Returns the clean page, or an error code. */
export function cleanPage(raw: unknown): BookingPage | 'bad_slug' | 'reserved_slug' | 'bad_name' | 'bad_tz' | 'bad_hours' | 'bad_days' {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const slug = clip(o.slug, 40).toLowerCase();
  if (!SLUG_RE.test(slug)) return 'bad_slug';
  if (RESERVED.has(slug)) return 'reserved_slug';
  const name = clip(o.name, BL.name);
  if (!name) return 'bad_name';
  const tz = clip(o.tz, 60);
  if (!validTz(tz)) return 'bad_tz';
  const days = [...new Set((Array.isArray(o.days) ? o.days : []).filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  if (!days.length) return 'bad_days';
  const start = Number(o.start), end = Number(o.end);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > 24 * 60 || end - start < SLOT_MIN || start % SLOT_MIN || end % SLOT_MIN) return 'bad_hours';
  const notice = Math.min(Math.max(Number.isInteger(o.notice) ? (o.notice as number) : 12, 1), 72);
  return { slug, name, tz, days, start, end, notice, enabled: o.enabled === true };
}

/** Minutes the zone is ahead of UTC at this instant. */
function offsetMin(at: number, tz: string): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
  return Math.round((asUtc - Math.floor(at / 60000) * 60000) / 60000);
}

/** The instant for a wall-clock time in a zone. A time skipped by a spring clock change comes out an hour off. */
export function zonedToUtc(y: number, m: number, d: number, minutes: number, tz: string): number {
  const guess = Date.UTC(y, m, d, 0, minutes);
  const first = guess - offsetMin(guess, tz) * 60000;
  return guess - offsetMin(first, tz) * 60000;
}

/** Today's date in the zone, as year, month (0-11), day and weekday. */
function zonedDate(at: number, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month - 1, d: +p.day };
}

/** Every open 15-minute start from the notice window to the horizon, minus the taken ones, as epoch milliseconds. */
export function openSlots(page: BookingPage, now: number, taken: number[] = [], horizonDays: number = BL.horizonDays): number[] {
  const busy = new Set(taken);
  const earliest = now + page.notice * 3600_000;
  const out: number[] = [];
  const t = zonedDate(now, page.tz);
  for (let i = 0; i <= horizonDays; i++) {
    const noon = new Date(Date.UTC(t.y, t.m, t.d + i, 12));
    const wd = noon.getUTCDay();
    if (!page.days.includes(wd)) continue;
    for (let min = page.start; min + SLOT_MIN <= page.end; min += SLOT_MIN) {
      const at = zonedToUtc(noon.getUTCFullYear(), noon.getUTCMonth(), noon.getUTCDate(), min, page.tz);
      if (at >= earliest && !busy.has(at)) out.push(at);
    }
  }
  return [...new Set(out)].sort((a, b) => a - b).slice(0, 400);
}

export const timeLabel = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export const parseTime = (s: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  return m ? +m[1] * 60 + +m[2] : NaN;
};

// ---- Browser side ----
async function call(path: string, method: string, token: string, body?: unknown): Promise<{ ok: boolean; j: Record<string, any> }> {
  const res = await fetch(path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }).catch(() => null);
  if (!res) return { ok: false, j: { error: 'network' } };
  return { ok: res.ok, j: ((await res.json().catch(() => ({}))) as Record<string, any>) ?? {} };
}
export interface BookingRow { id: string; start_at: string; name: string; email: string; phone: string; business: string; note: string }
export const getSlots = (slug: string) => call('/api/leads?op=book-slots&slug=' + encodeURIComponent(slug), 'GET', '');
export const bookSlot = (input: { slug: string; start: string; name: string; email: string; phone: string; business: string; note: string; website: string }) => call('/api/leads?op=book', 'POST', '', input);
export const getMyBooking = (token: string) => call('/api/leads?op=booking', 'GET', token);
export const saveMyBooking = (token: string, page: BookingPage) => call('/api/leads?op=booking-save', 'POST', token, page);
export const cancelBooking = (token: string, id: string) => call('/api/leads?op=booking-cancel', 'POST', token, { id });
export const bookingLink = (slug: string, origin = typeof location !== 'undefined' ? location.origin : 'https://hellostrat.com') => `${origin}/#/book/${slug}`;
