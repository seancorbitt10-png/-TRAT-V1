// One check for "this text looks like a secret", used in the browser and on the server. Erasable TypeScript only.
import { looksLikeSecret as base, SECRET_REPLY } from './helper.ts';

export { SECRET_REPLY };

/** Long tokens, card numbers and SSNs (from helper.ts), plus "password is ...", "api key: ..." style lines. */
export function looksLikeSecret(text: string): boolean {
  return base(text) || /\b(password|passcode|pin|api[ _-]?key|secret|token)\s*(is|=|:)\s*\S{4,}/i.test(text);
}
