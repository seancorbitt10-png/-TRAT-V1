// Vercel serverless function: GET /api/leads. Shop requests passed to the signed-in operator.
import { handleLeads, type LeadEnv } from '../server/leads.ts';

export async function GET(request: Request): Promise<Response> {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const env = (globalThis as { process?: { env?: LeadEnv } }).process?.env ?? {};
  const out = await handleLeads({ method: 'GET', token }, env, fetch as never);
  return new Response(JSON.stringify(out.body), { status: out.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
