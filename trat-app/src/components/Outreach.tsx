import { useEffect, useState } from 'react';
import { Copy, Mail, Send, Sparkles } from 'lucide-react';
import { useAuth } from '../lib/authctx';
import { AgentError, draftOutreach, plainAgentError, sendOutreach, type OutreachStatus } from '../lib/agent';
import { approveSequence, deskError } from '../lib/deskApi';
import { cleanOutreach, emailHash, FOLLOW_DAYS, footer, nextStep, senderMissing, STEP_LABEL, STOP_LABEL, type Outreach, type Sender, type StopReason } from '../lib/outreach';
import type { Shop, Stage } from '../lib/shops';

const when = (iso: string | number) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** Who the emails come from. The mailing address is required by US email law before anything can go out. */
export function SenderForm({ sender, onSave }: { sender: Sender; onSave: (s: Sender) => void }) {
  const [f, setF] = useState<Sender>(sender);
  const [msg, setMsg] = useState('');
  const missing = senderMissing(sender);
  const set = (k: keyof Sender) => (e: React.ChangeEvent<HTMLInputElement>) => { setF({ ...f, [k]: e.target.value }); setMsg(''); };
  return (
    <details className="glass p-5" open={missing.length > 0 && missing.length < 4 ? true : undefined}>
      <summary className="cursor-pointer text-lg font-semibold">
        <Mail size={18} aria-hidden className="mr-2 inline" />Your email details
        <span className="ml-2 text-sm font-normal text-muted">{missing.length ? `Still needed: ${missing.join(', ')}.` : 'Ready.'}</span>
      </summary>
      <p className="m-0 mt-2 max-w-prose text-sm text-muted">Every cold email ends with your name, your business, your mailing address and a way to unsubscribe. US email law requires them, so nothing goes out without them.</p>
      <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSave(f); setMsg('Saved.'); }}>
        <label className="text-sm"><span className="mb-1 block font-semibold">Your name</span><input className="field w-full" value={f.name} onChange={set('name')} maxLength={80} autoComplete="name" /></label>
        <label className="text-sm"><span className="mb-1 block font-semibold">Your business name</span><input className="field w-full" value={f.company} onChange={set('company')} maxLength={120} autoComplete="organization" /></label>
        <label className="text-sm sm:col-span-2"><span className="mb-1 block font-semibold">Mailing address</span><input className="field w-full" value={f.address} onChange={set('address')} maxLength={300} placeholder="Street address, PO box or registered mailbox" autoComplete="street-address" /></label>
        <label className="text-sm"><span className="mb-1 block font-semibold">Reply-to email</span><input className="field w-full" type="email" value={f.replyTo} onChange={set('replyTo')} maxLength={200} autoComplete="email" /></label>
        <label className="text-sm"><span className="mb-1 block font-semibold">Booking link (optional)</span><input className="field w-full" value={f.booking} onChange={set('booking')} maxLength={300} placeholder="https://…" /></label>
        <label className="text-sm"><span className="mb-1 block font-semibold">Your Stripe payment link (optional)</span><input className="field w-full" value={f.payment} onChange={set('payment')} maxLength={300} placeholder="https://buy.stripe.com/…" /></label>
        <label className="text-sm"><span className="mb-1 block font-semibold">Client sign-up link (optional)</span><input className="field w-full" value={f.signup} onChange={set('signup')} maxLength={300} placeholder="Copy it from the Clients page" /></label>
        <p className="m-0 text-xs text-muted sm:col-span-2">When a prospect is ready to start, the AI's answer may include your payment link and sign-up link. No other links are ever added to your emails.</p>
        <div className="flex items-center gap-3 sm:col-span-2">
          <button className="btn btn-primary">Save</button>
          <span className="text-sm text-muted" role="status">{msg}</span>
        </div>
      </form>
    </details>
  );
}

export function sendingNote(st: OutreachStatus | null): string {
  if (!st) return 'Sign in to see whether sending is on.';
  if (st.sending) return `Sending is on. Each email goes only when you press Send, up to ${st.dailyMax ?? 40} a day.`;
  if (st.reason === 'not_allowed') return 'Sending is on for this site, but not for this account. Copy each email and send it from your own inbox.';
  if (st.reason === 'off') return 'Sending from $TRAT is off until the site owner connects an email sender and turns it on. Until then, copy each email and send it from your own inbox.';
  return 'Sending is switched on but not fully set up yet. Until it is, copy each email and send it from your own inbox.';
}

const SEND_ERR: Record<string, string> = {
  sending_off: 'Sending is off right now. Copy the email instead.',
  not_allowed: 'This account is not allowed to send. Copy the email instead.',
  sign_in_required: 'Please sign in again.',
  bad_email: "The shop's email address doesn't look right.",
  sender_incomplete: 'Fill in Your email details first.',
  unsubscribed: 'This address unsubscribed, so it was not sent.',
  daily_limit: "You've reached today's sending limit. Try again tomorrow.",
  already_sent: 'This email was already sent to this shop.',
  out_of_order: 'The emails go in order. Send the earlier one first.',
  not_due: 'This follow-up is not due yet.',
  looks_like_secret: 'The email looks like it has a password or key in it, so it was not sent.',
  check_failed: "I couldn't check the unsubscribe list, so nothing was sent. Try again in a minute.",
  save_failed: "I couldn't record the email, so nothing was sent. Try again in a minute.",
  send_failed: 'The email service did not accept it. Nothing was sent.',
  network: "I couldn't reach the server. Nothing was sent.",
};

/** Cold email for one shop: AI drafts, the operator edits, and each email goes only on the operator's click. */
export function ShopEmails({ shop, sender, status, onEmail, onOutreach, onStage, bizId }: { shop: Shop; sender: Sender; status: OutreachStatus | null; onEmail: (e: string) => void; onOutreach: (o: Outreach) => void; onStage: (s: Stage) => void; bizId?: string }) {
  const auth = useAuth();
  const signedIn = auth.enabled && !!auth.session;
  const [email, setEmail] = useState(shop.email);
  const [o, setO] = useState<Outreach | undefined>(shop.outreach);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const missing = senderMissing(sender);
  const next = nextStep(o, Date.now());
  const started = !!o?.sent.some(Boolean);
  const save = (n: Outreach) => { const c = cleanOutreach(n)!; setO(c); onOutreach(c); };

  // An address that used an unsubscribe link stops its sequence for good.
  useEffect(() => {
    if (!shop.email || !status?.unsubscribed.length || !o || o.stop === 'unsubscribed') return;
    let live = true;
    void emailHash(shop.email).then((h) => { if (live && status.unsubscribed.includes(h)) save({ ...o, stop: 'unsubscribed' }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop.email, status]);

  const write = async () => {
    setBusy(true);
    setMsg('');
    try {
      const notes = shop.notes.map((n) => n.text).filter((t) => !/^Moved to /.test(t)).slice(0, 3);
      const d = await draftOutreach(await auth.token(), { name: shop.name, trade: shop.trade, area: shop.setup.area, website: shop.website, notes }, sender, bizId);
      save({ subject: d.subject, emails: d.emails, sent: ['', '', ''] });
      setMsg('Drafted. Read each email and change anything that is not right before it goes out.');
    } catch (e) {
      setMsg(plainAgentError(e instanceof AgentError ? e.code : 'failed'));
    }
    setBusy(false);
  };

  const markSent = (step: number, at: string) => {
    if (!o) return;
    save({ ...o, sent: o.sent.map((s, i) => (i === step ? at : s)) });
    if (step === 0 && shop.stage === 'new') onStage('contacted');
  };

  const sendNow = async (step: number) => {
    if (!o) return;
    setBusy(true);
    setMsg('');
    const r = await sendOutreach(await auth.token(), { to: shop.email, subject: o.subject, body: o.emails[step], step, sender });
    if (r.ok) {
      markSent(step, r.sentAt);
      setMsg(`Sent to ${shop.email}.`);
    } else {
      if (r.error === 'unsubscribed') save({ ...o, stop: 'unsubscribed' });
      setMsg((SEND_ERR[r.error] ?? 'Nothing was sent. Try again in a moment.') + (r.dueAt ? ` It is due ${when(r.dueAt)}.` : ''));
    }
    setBusy(false);
  };

  // Approving hands the whole sequence to $TRAT: the first email goes now (when sending is on), the follow-ups on
  // their days, and any reply or unsubscribe stops it. The server checks claims, opt-outs and limits again.
  const schedule = async () => {
    if (!o || !bizId) return;
    setBusy(true);
    setMsg('');
    const r = await approveSequence(await auth.token(), { bizId, to: shop.email, subject: o.subject, emails: o.emails, sender, website: shop.website });
    setBusy(false);
    if (!r.ok) return setMsg(deskError(r.error));
    const now = new Date().toISOString();
    save({ ...o, queued: now, ...(r.j.sentFirst ? { sent: [now, '', ''] } : {}) });
    if (shop.stage === 'new') onStage('contacted');
    setMsg(r.j.sentFirst ? `Approved. The first email went to ${shop.email}; the follow-ups go on day 3 and day 7 unless they reply.` : 'Approved and saved. It goes out as soon as sending is switched on for this site, then the follow-ups on day 3 and day 7.');
  };

  const copy = async (step: number) => {
    if (!o) return;
    const text = `Subject: ${step > 0 ? 'Re: ' : ''}${o.subject}\n\n${o.emails[step]}\n\n${footer(sender)}`;
    try {
      await navigator.clipboard.writeText(text);
      setMsg('Copied. After you send it from your inbox, press "I sent it" so the follow-ups are timed right.');
    } catch {
      setMsg("Your browser didn't allow copying. Select the text and copy it by hand.");
    }
  };

  const stop = (why: StopReason) => {
    if (!o) return;
    save({ ...o, stop: why });
    if (why === 'booked') onStage('meeting');
    if (why === 'no') onStage('lost');
  };

  return (
    <div>
      <h3 className="flex items-center gap-2 text-lg"><Mail size={18} aria-hidden /> Cold email</h3>
      <p className="m-0 mt-1 text-sm text-muted">The AI writes a first email and two short follow-ups asking for a 15-minute call. You read them, and each one goes only when you say so. No texts or calls are sent.</p>

      <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); onEmail(email); setMsg(email.trim() ? 'Email saved.' : ''); }}>
        <label className="min-w-60 flex-1 text-sm">
          <span className="mb-1 block font-semibold">Owner's business email</span>
          <input className="field w-full" type="email" value={email} maxLength={200} onChange={(e) => setEmail(e.target.value)} placeholder="From the shop's own website or listing" />
        </label>
        <div className="flex items-end"><button className="btn">Save email</button></div>
      </form>

      {missing.length > 0 && <p className="m-0 mt-2 text-sm font-semibold" role="status">Before anything goes out, fill in Your email details at the top of this page: {missing.join(', ')}.</p>}
      {!signedIn && <p className="m-0 mt-2 text-sm font-semibold" role="status">{auth.enabled ? 'Sign in to have the AI write these emails.' : 'Writing these needs sign-in, and sign-in is not set up on this site yet.'}</p>}

      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn btn-primary" disabled={busy || !signedIn || started || !!o?.queued} onClick={() => void write()}>
          <Sparkles size={16} aria-hidden /> {o ? 'Write them again' : 'Write the emails'}
        </button>
        {o && bizId && !o.queued && !started && !o.stop && (
          <button className="btn" disabled={busy || !signedIn || !!missing.length || !shop.email} onClick={() => void schedule()} title={!shop.email ? "Add the owner's email first" : undefined}>
            <Send size={16} aria-hidden /> Approve and let $TRAT send them
          </button>
        )}
      </div>
      {o?.queued && <p className="m-0 mt-2 text-sm font-semibold" role="status">Approved {when(o.queued)}. $TRAT sends this sequence on schedule and stops it if they reply or unsubscribe.</p>}

      {o && (
        <div className="mt-4 flex flex-col gap-4">
          <p className="m-0 text-sm text-muted" role="status">{sendingNote(status)}</p>
          {o.stop && <p className="m-0 text-sm font-semibold">Stopped: {STOP_LABEL[o.stop]}. No more emails go to this shop.</p>}
          <label className="text-sm">
            <span className="mb-1 block font-semibold">Subject</span>
            <input className="field w-full" value={o.subject} maxLength={120} disabled={started} onChange={(e) => save({ ...o, subject: e.target.value })} />
          </label>
          {o.emails.map((body, i) => {
            const isNext = next?.step === i;
            const sentAt = o.sent[i];
            const ready = isNext && next.due && !missing.length && !!shop.email;
            return (
              <div key={i} className="rounded-2xl border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{STEP_LABEL[i]}{i > 0 ? ` (day ${FOLLOW_DAYS[i]})` : ''}</span>
                  <span className="text-sm text-muted">{sentAt ? `Sent ${when(sentAt)}` : isNext ? (next.due ? 'Ready to send' : `Due ${when(next.dueAt)}`) : ''}</span>
                </div>
                <label className="mt-2 block text-sm">
                  <span className="sr-only">{STEP_LABEL[i]} text</span>
                  <textarea className="field min-h-32 w-full" value={body} maxLength={3000} disabled={!!sentAt} onChange={(e) => save({ ...o, emails: o.emails.map((x, j) => (j === i ? e.target.value : x)) })} />
                </label>
                <pre className="m-0 mt-1 whitespace-pre-wrap text-xs text-faint">{footer(sender, status?.sending ? '[unsubscribe link]' : undefined)}</pre>
                {isNext && !o.stop && !o.queued && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {status?.sending ? (
                      <button className="btn btn-primary" disabled={busy || !ready} onClick={() => void sendNow(i)}><Send size={16} aria-hidden /> Send to {shop.email || 'the shop'}</button>
                    ) : (
                      <>
                        <button className="btn" disabled={!!missing.length} onClick={() => void copy(i)}><Copy size={16} aria-hidden /> Copy</button>
                        <button className="btn" disabled={!next.due} onClick={() => markSent(i, new Date().toISOString())}>I sent it</button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {started && !o.stop && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Stop the emails">
              <button className="btn" onClick={() => stop('replied')}>They replied</button>
              <button className="btn" onClick={() => stop('booked')}>Call booked</button>
              <button className="btn" onClick={() => stop('no')}>Not interested</button>
            </div>
          )}
        </div>
      )}
      {msg && <p className="m-0 mt-2 text-sm" role="status">{msg}</p>}
    </div>
  );
}
