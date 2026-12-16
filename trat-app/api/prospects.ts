// Vercel serverless function: GET /api/prospects (is it available?) and POST /api/prospects (search).
// Off until GOOGLE_PLACES_API_KEY is set in Vercel.
import { handleProspects, type ProspectEnv } from '../server/prospects.ts';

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
  const env = (globalThis as { process?: { env?: ProspectEnv } }).process?.env ?? {};
  const out = await handleProspects({ method: request.method, token, body }, env, fetch as never);
  return new Response(JSON.stringify(out.body), { status: out.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
export const GET = handle;
export const POST = handle;
