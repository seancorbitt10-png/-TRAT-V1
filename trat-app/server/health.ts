// GET /api/health: booleans only. Never returns a value, a key, a model name or an error text.
import { aiConfigured, type Env } from './provider.ts';
import { authConfig, type AuthEnv } from './auth.ts';
import type { Fetch } from './provider.ts';
import { schemaState } from './db.ts';
import type { UsageEnv } from './usage.ts';

export type HealthEnv = Env & AuthEnv & UsageEnv & { AGENT_PAUSED?: string };
export interface Health {
  ok: true;
  aiConfigured: boolean;
  paused: boolean;
  supabaseConfigured: boolean;
  /** True once the newest supabase/schema.sql has been run. */
  databaseReady?: boolean;
}

export function health(env: HealthEnv): Health {
  return { ok: true, aiConfigured: aiConfigured(env), paused: env.AGENT_PAUSED === '1', supabaseConfigured: !!authConfig(env) };
}
/** The same, plus whether the database has the newest schema. */
export async function healthWithDatabase(env: HealthEnv, doFetch: Fetch): Promise<Health> {
  return { ...health(env), databaseReady: (await schemaState(env, doFetch)) === 'ready' };
}
