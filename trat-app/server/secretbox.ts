// Encrypts connection secrets (for example a MailerLite API key) before they are stored.
// AES-256-GCM with a fresh random 12-byte IV per record. The key comes from env CONNECTIONS_KEY (32 random bytes, base64).
// The record's owner and provider are bound in as additional data, so a ciphertext copied to another row will not decrypt.
// Web Crypto only (no Node types). Erasable TypeScript only.

export interface SecretEnv {
  CONNECTIONS_KEY?: string;
}
export interface Sealed {
  ct: string;
  iv: string;
  /** Key version, so the key can be rotated later without losing old records. */
  v: number;
}
export const KEY_VERSION = 1;

const b64 = (u: Uint8Array) => {
  let s = '';
  for (const c of u) s += String.fromCharCode(c);
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const utf8 = (s: string) => new TextEncoder().encode(s);

/** The raw 32-byte key, or null when it is missing or malformed. Null means the connections feature is off. */
export function connectionsKey(env: SecretEnv): Uint8Array | null {
  const raw = (env.CONNECTIONS_KEY || '').trim();
  if (!raw) return null;
  try {
    const k = unb64(raw);
    return k.length === 32 ? k : null;
  } catch {
    return null;
  }
}

const importKey = (raw: Uint8Array) => crypto.subtle.importKey('raw', raw as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']);

export async function seal(plain: string, raw: Uint8Array, aad: string): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource, additionalData: utf8(aad) as BufferSource }, await importKey(raw), utf8(plain) as BufferSource));
  return { ct: b64(ct), iv: b64(iv), v: KEY_VERSION };
}

/** Returns the plain secret, or null if the record was tampered with, moved, or sealed with another key. */
export async function unseal(s: Sealed, raw: Uint8Array, aad: string): Promise<string | null> {
  if (s.v !== KEY_VERSION) return null;
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(s.iv) as BufferSource, additionalData: utf8(aad) as BufferSource }, await importKey(raw), unb64(s.ct) as BufferSource);
    return new TextDecoder().decode(pt);
  } catch {
    return null;
  }
}

/** Hex SHA-256, used to record what was approved in the audit log without storing it twice. */
export async function sha256Hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(s) as BufferSource));
  return Array.from(d, (x) => x.toString(16).padStart(2, '0')).join('');
}
