// Vercel serverless function: DELETE /api/account. Deletes the signed-in person's account and data. Off without the service-role key.
import { handleDeleteAccount } from '../server/account.ts';
import type { AuthEnv } from '../server/auth.ts';
import type { UsageEnv } from '../server/usage.ts';

export async function DELETE(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const env = (globalThis as { process?: { env?: AuthEnv & UsageEnv } }).process?.env ?? {};
  const out = await handleDeleteAccount({ method: 'DELETE', token, body }, env, fetch as never);
  return new Response(JSON.stringify(out.body), { status: out.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
