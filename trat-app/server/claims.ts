// One prospect, one operator, per business: the key that identifies a company across operators, and how long a claim lasts.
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
/** A claim holds this long after the last email, unless the company became the operator's client. */
export const CLAIM_DAYS = 60;
