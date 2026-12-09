// Vercel serverless function: POST /api/chat. Reads keys from environment variables set in the Vercel dashboard.
import { handleChat, type Env } from '../server/ai.ts';

export async function POST(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  const env = (globalThis as { process?: { env?: Env } }).process?.env ?? {};
  const out = await handleChat({ method: 'POST', ip, body }, env, fetch as never);
  return new Response(JSON.stringify(out.body), { status: out.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

export function GET(): Response {
  return new Response(JSON.stringify({ error: 'method_not_allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
}
