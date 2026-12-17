// Vercel serverless function: POST /api/twilio?event=voice (a call came in) and POST /api/twilio?event=sms (a text came in).
// One file for both, because the Hobby plan allows 12 functions per deployment. Off until RECOVERY_LINES_ENABLED=1;
// every request must carry a valid Twilio signature, which covers the full URL including ?event=.
import { handleSms, handleVoice, supabaseLineStore, type LineEnv } from '../server/lines.ts';

export async function POST(request: Request): Promise<Response> {
  const env = (globalThis as { process?: { env?: LineEnv } }).process?.env ?? {};
  const event = new URL(request.url).searchParams.get('event');
  if (event !== 'voice' && event !== 'sms') return new Response('', { status: 404 });
  const params: Record<string, string> = {};
  try {
    const form = await request.formData();
    for (const [k, v] of form.entries()) if (typeof v === 'string') params[k] = v;
  } catch {
    /* not a Twilio form post: the signature check fails */
  }
  const signature = request.headers.get('x-twilio-signature') || '';
  const input = { url: request.url, params, signature };
  const store = supabaseLineStore(env, fetch as never);
  const out = event === 'voice' ? await handleVoice(input, env, fetch as never, store) : await handleSms(input, env, fetch as never, store);
  return new Response(out.twiml, { status: out.status, headers: { 'content-type': 'text/xml', 'cache-control': 'no-store' } });
}
