// Vercel serverless function: GET /api/health. Says whether the pieces are configured, as booleans only.
import { healthWithDatabase, type HealthEnv } from '../server/health.ts';

export async function GET(): Promise<Response> {
  const env = (globalThis as { process?: { env?: HealthEnv } }).process?.env ?? {};
  return new Response(JSON.stringify(await healthWithDatabase(env, fetch as never)), { status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
