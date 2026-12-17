// Vercel serverless function: GET /api/lines (my lines) and POST /api/lines (save a line's shop setup and alert phone).
import { handleMyLines, type LineEnv } from '../server/lines.ts';

async function handle(request: Request): Promise<Response> {
  let body: unknown = null;
  if (request.method === 'POST') {
    try {
      body = await request.json();
    } catch {
      body = null;
    }
  }
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const env = (globalThis as { process?: { env?: LineEnv } }).process?.env ?? {};
  const out = await handleMyLines({ method: request.method, token, body }, env, fetch as never);
  return new Response(JSON.stringify(out.body), { status: out.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
export const GET = handle;
export const POST = handle;
