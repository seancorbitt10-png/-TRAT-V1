// Small helpers around the AI for the desk and cold email. Erasable TypeScript only.
import { callProvider, ProviderError, type Env as AiEnv, type Fetch } from './provider.ts';

export type Ai = (system: string, user: string, maxOut: number) => Promise<string | null>;
export const providerAi = (env: AiEnv, doFetch: Fetch): Ai => async (system, user, maxOut) => {
  try {
    const r = await callProvider(env, system, [{ role: 'user', content: user.slice(0, 6000) }], doFetch, maxOut);
    return r.text;
  } catch (e) {
    if (!(e instanceof ProviderError)) console.log(JSON.stringify({ kind: 'trat_desk', ai: 'error' }));
    return null;
  }
};
export function parseJson<T>(text: string): T | null {
  const m = /\{[\s\S]*\}/.exec(text || '');
  if (!m) return null;
  try {
    return JSON.parse(m[0]) as T;
  } catch {
    return null;
  }
}
/** Keeps text that came from outside from closing the <data> block it sits in. */
export const asData = (s: string) => s.replace(/<\s*\/?\s*data\s*>/gi, '[data]').replace(/<<</g, '‹‹‹').replace(/>>>/g, '›››');
export const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, n) : '');
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const INSTANCE = /^[a-z0-9][a-z0-9-]{0,79}$/;
export const DAY = 86_400_000;
/** Removes quoted earlier messages so the AI reads only what the person wrote now. */
export const newPart = (t: string) => t.replace(/\r\n?/g, '\n').split(/\n(?:On .{5,120} wrote:|On .{5,80}\n.{2,80} wrote:|-{2,} ?Original Message ?-{2,}|_{10,}\n|From: .+\n(?:Sent|Date): )/)[0].split('\n').filter((l) => !l.startsWith('>')).join('\n').trim().slice(0, 3000);
