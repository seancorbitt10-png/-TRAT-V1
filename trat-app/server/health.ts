// GET /api/health: booleans only. Never returns a value, a key, a model name or an error text.
import { aiConfigured, type Env } from './provider.ts';
import { authConfig, type AuthEnv } from './auth.ts';

export type HealthEnv = Env & AuthEnv & { AGENT_PAUSED?: string };
export interface Health {
  ok: true;
  aiConfigured: boolean;
  paused: boolean;
  supabaseConfigured: boolean;
}

export function health(env: HealthEnv): Health {
  return { ok: true, aiConfigured: aiConfigured(env), paused: env.AGENT_PAUSED === '1', supabaseConfigured: !!authConfig(env) };
}
