// Vercel serverless function: POST /api/pause {paused: boolean}. The person's own kill switch: blocks their agent calls
// and approvals, and cancels every action still waiting for approval.
import { handlePause, type ConnEnv } from '../server/connections.ts';

export async function POST(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const env = (globalThis as { process?: { env?: ConnEnv } }).process?.env ?? {};
  const out = await handlePause({ method: 'POST', token, body }, env, fetch as never);
  return new Response(JSON.stringify(out.body), { status: out.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
