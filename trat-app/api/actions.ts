// Vercel serverless function: POST /api/actions/:id/approve and /api/actions/:id/reject (vercel.json rewrites them here).
// Runs an action the agent proposed, only after the signed-in person approves it.
import { handleAction } from '../server/actions.ts';
import type { ConnEnv } from '../server/connections.ts';

export async function POST(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const m = /\/api\/actions\/([^/]+)\/([^/?]+)/.exec(url.pathname);
  const id = url.searchParams.get('id') || m?.[1] || '';
  const op = url.searchParams.get('op') || m?.[2] || '';
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const env = (globalThis as { process?: { env?: ConnEnv } }).process?.env ?? {};
  const out = await handleAction({ method: 'POST', token, id, op }, env, fetch as never);
  return new Response(JSON.stringify(out.body), { status: out.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

export function GET(): Response {
  return new Response(JSON.stringify({ error: 'method_not_allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
}
