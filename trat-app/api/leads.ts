// Vercel serverless function for lead supply. One file for both routes, because the Hobby plan allows 12 functions.
// GET /api/leads: shop requests passed to the signed-in operator.
// POST /api/leads: the public "For shops" form. Off until Supabase's service key is set.
import { handleLeads, handleShopRequest, type LeadEnv } from '../server/leads.ts';

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export async function GET(request: Request): Promise<Response> {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const env = (globalThis as { process?: { env?: LeadEnv } }).process?.env ?? {};
  const out = await handleLeads({ method: 'GET', token }, env, fetch as never);
  return json(out.body, out.status);
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  const env = (globalThis as { process?: { env?: LeadEnv } }).process?.env ?? {};
  const out = await handleShopRequest({ method: 'POST', ip, body }, env, fetch as never);
  return json(out.body, out.status);
}
