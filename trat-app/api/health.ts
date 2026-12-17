// Vercel serverless function: GET /api/health. Says whether the pieces are configured, as booleans only.
import { health, type HealthEnv } from '../server/health.ts';

export function GET(): Response {
  const env = (globalThis as { process?: { env?: HealthEnv } }).process?.env ?? {};
  return new Response(JSON.stringify(health(env)), { status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
