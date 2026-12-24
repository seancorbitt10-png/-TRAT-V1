// One prospect, one $TRAT user, per business: the key that identifies a company across users, and how long a claim lasts.
// Erasable TypeScript only.

/** A company is identified by its website, or by its email domain when that is not a free mail provider. */
export function prospectKey(raw: { website?: unknown; email?: unknown }): string {
  const host = (u: string) => {
    try {
      return new URL(/^[a-z]+:/i.test(u) ? u : 'https://' + u).hostname.replace(/^www\./, '').toLowerCase();
    } catch {
      return '';
    }
  };
  const web = typeof raw.website === 'string' && raw.website.trim() ? host(raw.website.trim()) : '';
  if (web) return 'w:' + web;
  const email = typeof raw.email === 'string' ? raw.email.toLowerCase() : '';
  const dom = email.split('@')[1] ?? '';
  if (dom && !/^(gmail|googlemail|yahoo|outlook|hotmail|icloud|aol|proton|protonmail|live|msn|me|mac)\./.test(dom)) return 'w:' + dom;
  return 'e:' + email;
}
/** How long nobody else running the same business may email a company after someone has. */
export const CLAIM_DAYS = 180;
/** How long a company is left alone by every $TRAT user, whatever the business, after its last first email. */
export const ANY_GAP_DAYS = 30;
