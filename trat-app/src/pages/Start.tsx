import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { TopoBackground } from '../components/TopoBackground';
import { FACT_FIELDS, parseFacts, type ClientFacts } from '../lib/desk';
import { getIntake, sendIntake } from '../lib/deskApi';
import { LegalLinks } from './Legal';

/** Public page where a new client gives the details their AI desk may use. No sign-in. */
export default function Start() {
  const { token = '' } = useParams();
  const [info, setInfo] = useState<{ business: string; lead: string; done: boolean } | null>(null);
  const [f, setF] = useState<Partial<ClientFacts>>({});
  const [err, setErr] = useState('');
  const [state, setState] = useState<'loading' | 'missing' | 'form' | 'sent'>('loading');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void getIntake(token).then((r) => {
      if ('error' in r) return setState('missing');
      setInfo(r);
      setF(r.facts ?? {});
      setState(r.done ? 'sent' : 'form');
    });
  }, [token]);
  const { missing } = parseFacts(f);
  return (
    <div className="relative min-h-dvh">
      <TopoBackground />
      <main className="relative mx-auto flex max-w-3xl flex-col gap-5 px-5 py-10">
        <Logo size={34} />
        <section className="glass p-7 sm:p-9">
          {state === 'loading' && <p className="m-0" role="status">Loading…</p>}
          {state === 'missing' && <><h1 className="text-3xl">This link isn't working</h1><p className="mt-2 text-muted">Ask the person who sent it for a new one.</p></>}
          {state === 'sent' && <><h1 className="text-3xl">Thanks, you're all set</h1><p className="mt-2 text-muted">Your details were received. You'll hear from the person who set this up once your assistant is live.</p></>}
          {state === 'form' && info && (
            <>
              <h1 className="text-[clamp(28px,4vw,40px)] leading-tight">Set up your assistant</h1>
              <p className="mt-3 max-w-[60ch] text-muted">Your assistant answers each {info.lead} by email within minutes and follows up politely. It only uses what you write here: it never makes up prices, promises or anything you didn't give it, and anything urgent goes straight to you.</p>
              <form className="mt-5 grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setErr('');
                const r = await sendIntake(token, f);
                setBusy(false);
                if (r.ok) setState('sent');
                else setErr(r.error === 'missing' ? 'Please fill in every required field.' : r.error === 'looks_like_secret' ? 'Please remove any passwords or keys from the form.' : "That didn't save. Please try again in a minute.");
              }}>
                {FACT_FIELDS.map((x) => (
                  <label key={x.key} className={`text-sm ${x.max > 300 ? 'sm:col-span-2' : ''}`}>
                    <span className="mb-1 block font-semibold">{x.label}{x.required ? '' : ' (optional)'}</span>
                    {x.max > 300 ? (
                      <textarea className="field min-h-20 w-full" value={f[x.key] ?? ''} maxLength={x.max} placeholder={x.hint} onChange={(e) => setF({ ...f, [x.key]: e.target.value })} />
                    ) : (
                      <input className="field w-full" value={f[x.key] ?? ''} maxLength={x.max} placeholder={x.hint} onChange={(e) => setF({ ...f, [x.key]: e.target.value })} />
                    )}
                  </label>
                ))}
                {err && <p className="m-0 text-sm sm:col-span-2" role="alert">{err}</p>}
                <button className="btn btn-primary sm:col-span-2" disabled={busy || missing.length > 0}>{busy ? 'Saving…' : 'Send my details'}</button>
                <p className="m-0 text-xs text-faint sm:col-span-2">Do not put passwords, card numbers or patient information in this form.</p>
              </form>
            </>
          )}
        </section>
        <LegalLinks className="text-muted" />
      </main>
    </div>
  );
}
