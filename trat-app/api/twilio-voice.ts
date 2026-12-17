// Vercel serverless function: POST /api/twilio-voice. Twilio calls this for a recovery line. Off until RECOVERY_LINES_ENABLED=1;
// every request must carry a valid Twilio signature.
import { handleVoice, supabaseLineStore, type LineEnv } from '../server/lines.ts';

export async function POST(request: Request): Promise<Response> {
  const env = (globalThis as { process?: { env?: LineEnv } }).process?.env ?? {};
  const params: Record<string, string> = {};
  try {
    const form = await request.formData();
    for (const [k, v] of form.entries()) if (typeof v === 'string') params[k] = v;
  } catch {
    /* not a Twilio form post: the signature check below fails */
  }
  const signature = request.headers.get('x-twilio-signature') || '';
  const out = await handleVoice({ url: request.url, params, signature }, env, fetch as never, supabaseLineStore(env, fetch as never));
  return new Response(out.twiml, { status: out.status, headers: { 'content-type': 'text/xml', 'cache-control': 'no-store' } });
}
