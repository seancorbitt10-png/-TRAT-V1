// Vercel serverless function: GET / POST / DELETE /api/connections. Saves a platform key encrypted; never returns it.
import { handleConnections, type ConnEnv } from '../server/connections.ts';

async function handle(request: Request): Promise<Response> {
  let body: unknown = null;
  if (request.method !== 'GET') {
    try {
      body = await request.json();
    } catch {
      body = null;
    }
  }
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const env = (globalThis as { process?: { env?: ConnEnv } }).process?.env ?? {};
  const out = await handleConnections({ method: request.method, token, body }, env, fetch as never);
  return new Response(JSON.stringify(out.body), { status: out.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
export const GET = handle;
export const POST = handle;
export const DELETE = handle;
