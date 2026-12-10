// Checks a sign-in token with Supabase. Used by server functions so only signed-in people can spend AI credits.
// Erasable TypeScript only (node tests import it directly).
import type { Fetch } from './provider.ts';

export interface AuthEnv {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

export const authConfig = (env: AuthEnv) => {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const anon = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '';
  return url && anon ? { url, anon } : null;
};

/** Returns the user id for a valid token, or null. Never throws. */
export async function verifyUser(env: AuthEnv, token: string, doFetch: Fetch): Promise<{ id: string } | null> {
  const cfg = authConfig(env);
  if (!cfg || !token || token.length > 4000) return null;
  try {
    const r = await doFetch(cfg.url + '/auth/v1/user', { method: 'GET', headers: { apikey: cfg.anon, authorization: 'Bearer ' + token }, body: undefined as never });
    if (!r.ok) return null;
    const j = (await r.json()) as { id?: string };
    return typeof j?.id === 'string' && j.id ? { id: j.id } : null;
  } catch {
    return null;
  }
}
