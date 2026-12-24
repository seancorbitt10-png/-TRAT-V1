import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Copy } from 'lucide-react';
import { PublicShell, Sheet } from '../components/PublicShell';
import { FactsForm } from '../components/FactsForm';
import { copyText, Loading } from '../components/ui';
import { endIntake, getIntake, sendIntake, type IntakeInfo } from '../lib/deskApi';

const ERR: Record<string, string> = {
  missing: 'Please fill in every required field.',
  looks_like_secret: 'Please remove any passwords or keys from the form.',
  needs_lawyer: "This service isn't open for sign-ups yet.",
  full: "They can't take another client right now. Reply to their email and ask them when they can.",
  already_live: 'This is already running. To change your details, email the person who runs it.',
  stripe_error: "Stripe didn't answer, so nothing changed. Please try again in a minute.",
  not_paying: 'There is no payment to end.',
};

/** Public page for a shop owner: what they get, the price, their details, and payment. Later, the same link manages it. No sign-in. */
export default function Start() {
  const { token = '' } = useParams();
  const [params] = useSearchParams();
  const [info, setInfo] = useState<IntakeInfo | null>(null);
  const [err, setErr] = useState('');
  const [own, setOwn] = useState('');
  const [state, setState] = useState<'loading' | 'missing' | 'off' | 'ready'>('loading');
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(false);
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState('');
  const load = () => getIntake(token).then((r) => {
    if ('error' in r) return setState(r.error === 'not_found' ? 'missing' : 'off');
    setInfo(r);
    setState('ready');
  });
  useEffect(() => { void load(); }, [token]);

  const by = info ? [info.by.name, info.by.company].filter(Boolean).join(', ') : '';
  const paid = params.get('paid') === '1' || info?.pay === 'active' || info?.pay === 'cancelling' || info?.pay === 'past_due';
  const send = async (facts: Parameters<typeof sendIntake>[1]) => {
    setBusy(true);
    setErr('');
    const r = await sendIntake(token, facts);
    if (r.ok && typeof r.j.url === 'string') { window.location.assign(r.j.url); return; }
    setBusy(false);
    if (r.ok) { setOwn(String(r.j.own ?? '')); setEdit(false); setInfo((i) => (i ? { ...i, done: true, facts } : i)); }
    else setErr(ERR[r.error] ?? "That didn't save. Please try again in a minute.");
  };

  return (
    <PublicShell seed={'start' + token} wide intro={info && !info.done && state === 'ready' ? (
      <div className="max-w-[760px]">
        <h1 className="text-[clamp(32px,5vw,54px)]">Answer every {info.lead.replace(/ \(.*\)/, '')} in minutes</h1>
        <p className="m-0 mt-4 max-w-[60ch] text-[17px] leading-relaxed text-muted">{info.pitch}</p>
      </div>
    ) : undefined}>
      {state !== 'ready' || !info ? (
        <Sheet className="max-w-[640px]">
          {state === 'loading' ? <Loading label="Loading" rows={4} /> : state === 'missing' ? <><h1>This link isn't working</h1><p className="m-0 mt-3">Ask the person who sent it for a new one.</p></> : <><h1>Not available right now</h1><p className="m-0 mt-3">Please try again in a few minutes.</p></>}
        </Sheet>
      ) : info.held ? (
        <Sheet className="max-w-[640px]"><h1>Not open yet</h1><p className="m-0 mt-3">This service isn't taking sign-ups yet. {by && `Ask ${by} when it opens.`}</p></Sheet>
      ) : info.done && !edit ? (
        <Sheet className="max-w-[720px]">
          <h1>{info.status === 'live' ? 'Your assistant is running' : paid ? "You're all set" : info.canPay ? 'One step left' : 'Thanks, we have your details'}</h1>
          <p className="m-0 mt-3">
            {info.pay === 'past_due' ? 'Your last payment failed. Stripe has emailed you a link to update your card.' : info.pay === 'cancelling' ? 'The service has been ended. It runs until the end of the month you paid for.' : info.status === 'live' ? `It answers each ${info.lead} by email, using only the details you gave.` : paid ? 'Your payment went through. Your assistant starts within a few minutes.' : info.canPay ? `Pay $${info.price} a month on Stripe's own page and your assistant starts.` : `${by || 'The person who set this up'} will write to you when your assistant is live.`}
          </p>
          {info.status === 'live' && info.leadAddress && (
            <div className="mt-6">
              <h2>Send your requests here</h2>
              <p className="m-0 mt-1 text-muted">Set your website form, or your Angi or Thumbtack emails, to forward to this address:</p>
              <div className="mt-2 flex flex-wrap items-center gap-2"><code className="tile min-w-0 max-w-full truncate px-3 py-2.5 font-sans">{info.leadAddress}</code><button className="btn" onClick={() => void copyText(info.leadAddress, setMsg)}><Copy size={16} aria-hidden /> Copy</button></div>
            </div>
          )}
          {own && !paid && <p className="m-0 mt-5">Keep this link to see or end your service later: <a className="link break-all" href={own}>{own.replace('https://', '')}</a></p>}
          <div className="mt-6 flex flex-wrap items-center gap-2">
            {info.status !== 'live' && !paid && info.canPay && <button className="btn btn-primary btn-lg" disabled={busy} onClick={() => void send(info.facts)}>{busy ? 'Opening Stripe…' : `Pay $${info.price} a month`}</button>}
            {info.status !== 'live' && <button className="btn" onClick={() => setEdit(true)}>Change my details</button>}
            {(info.pay === 'active' || info.pay === 'past_due') && !sure && <button className="btn" onClick={() => setSure(true)}>End the service</button>}
          </div>
          {sure && (
            <div className="tile mt-4 p-4" role="group" aria-label="End the service">
              <p className="m-0">It runs until the end of the month you paid for, and then stops. You won't be charged again.</p>
              <div className="mt-3 flex gap-2"><button className="btn btn-danger" disabled={busy} onClick={async () => { setBusy(true); const r = await endIntake(token); setBusy(false); setSure(false); if (r.ok) { setMsg('Ended. You keep it until the end of the month you paid for.'); void load(); } else setMsg(ERR[r.error] ?? 'That did not work. Please try again in a minute.'); }}>Yes, end it</button><button className="btn" onClick={() => setSure(false)}>Keep it</button></div>
            </div>
          )}
          {(msg || err) && <p className="m-0 mt-4 font-bold" role="status">{msg || err}</p>}
        </Sheet>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_300px]">
          <Sheet>
            <h2>Tell your assistant about your business</h2>
            <p className="m-0 mb-6 mt-2 max-w-[60ch] text-muted">It uses only what you write here. It never makes up prices or promises, and anything urgent goes straight to you.</p>
            <FactsForm initial={info.facts ?? {}} busy={busy} needAll submitLabel={info.canPay ? `Continue to pay $${info.price} a month` : 'Send my details'} onSubmit={(facts) => void send(facts)} />
            {err && <p className="m-0 mt-4 font-bold text-neg" role="alert">{err}</p>}
            <p className="m-0 mt-5 text-sm text-muted">Do not put passwords, card numbers or patient information in this form.{info.canPay ? ' You enter your card on Stripe\u2019s own page.' : ''}</p>
          </Sheet>
          <aside className="px-1 lg:pt-4">
            {info.price ? <p className="m-0"><span className="num text-[44px] leading-none">${info.price}</span> <span className="text-muted">a month</span></p> : <p className="m-0 text-lg font-bold">Ask for the price</p>}
            <ul className="rule m-0 mt-5 list-none border-y border-line p-0">
              <li className="py-2.5">An answer to each {info.lead.replace(/ \(.*\)/, '')} within minutes</li>
              <li className="py-2.5">Polite follow-ups until they book or say no</li>
              <li className="py-2.5">An alert to you for anything urgent</li>
              <li className="py-2.5">End it any time from your own link</li>
            </ul>
            {by && <p className="m-0 mt-4 text-muted">Run for you by {by}. An AI writes the answers.</p>}
          </aside>
        </div>
      )}
    </PublicShell>
  );
}
