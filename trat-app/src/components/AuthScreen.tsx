import { useState } from 'react';
import { Link } from 'react-router-dom';
import { resetPassword, signedInHereBefore, signIn, signUp } from '../lib/auth';
import { useAuth } from '../lib/authctx';
import { LegalLinks } from '../pages/Legal';
import { Logo } from './Logo';
import { PasswordField } from './PasswordField';
import { shortFor } from './BizCert';
import { iconFor } from './icons';
import catalog from '../data/catalog.json';
import { BUSINESSES } from '../lib/businesses';
import { businessFee, PLANNED_CUT } from '../lib/pricing';
import { DESK_PROFILES } from '../lib/desk';

type Mode = 'in' | 'up';

/** Create an account or sign in. */
function SignInForm() {
  const { setSession, linkNote } = useAuth();
  const [mode, setMode] = useState<Mode>(() => (signedInHereBefore() || linkNote ? 'in' : 'up'));
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [age, setAge] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const switchTo = (m: Mode) => {
    setMode(m);
    setErr('');
    setMsg('');
  };

  const submit = async () => {
    setErr('');
    setMsg('');
    const e = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(e)) return setErr('Enter a valid email address.');
    if (pw.length < 8) return setErr('Use a password of at least 8 characters.');
    if (mode === 'up' && !age) return setErr('You need to be 13 or older to create an account.');
    setBusy(true);
    try {
      const r = mode === 'up' ? await signUp(e, pw) : await signIn(e, pw);
      if (r.error) setErr(r.error);
      else if ('message' in r && r.message) {
        // The account exists now and waits for the email link. Sign in is the next step.
        setMode('in');
        setPw('');
        setMsg(String(r.message));
      }
      if (r.session) setSession(r.session);
    } catch {
      setErr('Could not reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const note = msg || linkNote;
  return (
    <form id="account" className="panel w-full" aria-label={mode === 'in' ? 'Sign in' : 'Create an account'} onSubmit={(ev) => { ev.preventDefault(); void submit(); }}>
      <div className="p-6 sm:p-8">
        <div className="seg flex w-full" role="tablist" aria-label="Create an account or sign in">
          {(['up', 'in'] as Mode[]).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => switchTo(m)}>{m === 'up' ? 'Create account' : 'Sign in'}</button>
          ))}
        </div>
        <h2 className="mt-6 text-[26px]">{mode === 'in' ? 'Welcome back' : 'Look around for free'}</h2>
        <p className="m-0 mt-1.5 text-muted">{mode === 'in' ? 'Sign in to pick up where you left off.' : 'You pay only when you decide to run a business.'}</p>
        <div className="mt-5 flex flex-col gap-4">
          <label className="block"><span className="mb-1.5 block text-[16px] font-semibold">Email</span><input className="field w-full" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <PasswordField label={mode === 'up' ? 'Password (8 or more characters)' : 'Password'} value={pw} onChange={setPw} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
          {mode === 'up' && <label className="flex min-h-[28px] items-center gap-3"><input type="checkbox" checked={age} onChange={(e) => setAge(e.target.checked)} /> <span>I am 13 or older.</span></label>}
        </div>
        {err && <p className="m-0 mt-4 font-bold text-neg" role="alert">{err}</p>}
        {note && <p className="m-0 mt-4 font-bold" role="status">{note}</p>}
        <button className="btn btn-primary btn-lg mt-6 w-full" disabled={busy}>{busy ? 'One moment…' : mode === 'in' ? 'Sign in' : 'Create my account'}</button>
        {mode === 'in' && (
          <p className="m-0 mt-4">
            <button type="button" className="link" onClick={() => { const e = email.trim(); if (!e) return setErr('Type your email above, then press Forgot password again.'); setErr(''); setMsg('Sending…'); void resetPassword(e).then((r) => { if ('error' in r) { setMsg(''); setErr(r.error); } else setMsg('If that email has an account, a reset link is on its way. It can take a few minutes, and Gmail may add it to an earlier reset email in the same conversation.'); }); }}>Forgot password?</button>
          </p>
        )}
      </div>
    </form>
  );
}

const STEPS = [
  { title: 'Pick a business', text: 'Read what it does, what it costs and what can go wrong. Looking is free.' },
  { title: 'Set it up once', text: 'Choose your state, your price and your mailing address, then approve the emails the AI wrote.' },
  { title: 'The AI looks for clients', text: 'It writes to shop owners in your area, follows up, and answers what they ask.' },
  { title: 'Clients pay you', text: 'They sign up on your page. The AI then answers their customers every day, and you keep the client.' },
];

const BIG = 'max-w-[20ch] text-[clamp(28px,3vw,44px)] leading-[1.06]';

/** The public front page: what $TRAT is, what is open, what it costs, and the way in. */
export function AuthScreen() {
  return (
    <div className="map min-h-full">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-3 px-3 py-3 sm:px-7 sm:py-7 lg:gap-[25px]">
        <header className="panel flex items-center justify-between px-5 py-4 sm:px-7">
          <Logo size={54} />
          <Link to="/for-shops" className="btn">I own a shop</Link>
        </header>
        <div className="grid items-stretch gap-3 lg:grid-cols-[1fr_440px] lg:gap-[25px]">
          <section aria-labelledby="pitch" className="panel hero flex flex-col justify-center px-6 py-10 sm:px-10 lg:px-14 lg:py-16">
            <h1 id="pitch" className="text-[clamp(44px,6.2vw,92px)] font-[750] leading-[0.99] tracking-[-0.035em]">Own a business that <span className="text-purple">AI runs.</span></h1>
            <p className="m-0 mt-7 max-w-[46ch] text-[clamp(18px,1.5vw,21px)] leading-relaxed text-muted">Pick a service that local companies need. The AI looks for the clients, writes the emails and does the daily work. You own it and set the price.</p>
            <p className="m-0 mt-7 max-w-[56ch] border-l-2 border-purple pl-5">No income promises. A business still needs clients who decide to pay, and most new businesses earn little or nothing at first.</p>
          </section>
          <SignInForm />
        </div>

        <main className="flex flex-col gap-3 lg:gap-[25px]">
          <section aria-labelledby="open" className="panel px-5 py-9 sm:px-10 lg:py-14">
            <h2 id="open" className={BIG}>Six businesses that AI can run</h2>
            <p className="m-0 mt-3 max-w-[60ch] text-[17.5px] text-muted">Each one answers the customers of one kind of local company, quickly and politely, and keeps following up until they book or say no.</p>
            <ul className="m-0 mt-8 grid list-none gap-4 p-0 sm:grid-cols-2 xl:grid-cols-3">
              {BUSINESSES.map((b) => {
                const Icon = iconFor(b.icon);
                const held = !!DESK_PROFILES[b.id]?.needsLawyer;
                return (
                  <li key={b.id} className="card flex min-h-[214px] flex-col p-6">
                    <div className="flex items-start gap-4"><Icon size={32} strokeWidth={1.9} aria-hidden className="mt-0.5 flex-none" /><h3 className="text-[21px] leading-tight">{b.name}</h3></div>
                    <p className="m-0 mt-3 text-muted">{shortFor(b)}</p>
                    <p className="m-0 mt-auto pt-5">{held ? <span className="tag">In legal review</span> : <><span className="num text-[27px]">${businessFee(b.id)}</span> <span className="text-muted">a month</span></>}</p>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-labelledby="how" className="panel grid gap-x-14 gap-y-8 px-5 py-9 sm:px-10 lg:grid-cols-[1fr_1.7fr] lg:py-14">
            <h2 id="how" className={BIG}>From picking one to getting paid</h2>
            <ol className="rule m-0 list-none p-0">
              {STEPS.map((x, i) => (
                <li key={x.title} className="grid grid-cols-[64px_1fr] py-5 first:pt-0 last:pb-0">
                  <span className="grid size-10 place-items-center rounded-full border border-[#8a3ff2] bg-[var(--accent-solid)] text-[18px] font-bold" aria-hidden>{i + 1}</span>
                  <div><h3 className="text-[21px]">{x.title}</h3><p className="m-0 mt-1 max-w-[56ch] text-muted">{x.text}</p></div>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="hands" className="panel px-5 py-9 sm:px-10 lg:py-14">
            <h2 id="hands" className={BIG}>You choose how much you do</h2>
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              <div className="card p-6 sm:p-7"><h3 className="text-[21px]">Fully by AI</h3><p className="m-0 mt-2 text-muted">The AI answers each shop owner by email and sends them your sign-up page. You never have to talk to anyone.</p></div>
              <div className="card is-on p-6 sm:p-7"><h3 className="flex flex-wrap items-center gap-3 text-[21px]">With a short call from you <span className="tag tag-you">Recommended</span></h3><p className="m-0 mt-2 text-muted">The AI does everything up to the last step, and you take a 15-minute call with the owner. People say yes more easily to someone they've talked to.</p></div>
            </div>
          </section>

          <section aria-labelledby="cost" className="panel px-5 py-9 sm:px-10 lg:py-14">
            <h2 id="cost" className={BIG}>What it costs</h2>
            <dl className="m-0 mt-8 grid gap-4 md:grid-cols-3">
              {[
                ['Free', 'to look at every business and see how it works'],
                ['Monthly', "for each business you run. Run as many as you like, or two of the same in different areas, and cancel any time"],
                [`${PLANNED_CUT * 100}%`, 'of what your clients pay you. If they pay you nothing, this is nothing'],
              ].map(([k, v]) => <div key={k} className="card p-6"><dt className="num text-[38px] leading-none">{k}</dt><dd className="m-0 mt-3 max-w-[36ch] text-muted">{v}.</dd></div>)}
            </dl>
            <div className="mt-9 border-t border-line pt-7">
              <h2 className="!text-[24px]">Coming soon</h2>
              <p className="m-0 mt-2 max-w-[90ch] text-muted">{catalog.comingSoon.map((c) => c.name).join(', ')}. {catalog.openRule}</p>
            </div>
            <a href="#account" className="btn btn-primary btn-lg mt-9" onClick={(e) => { e.preventDefault(); const f = document.getElementById('account'); f?.scrollIntoView({ block: 'center' }); f?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true }); }}>Create a free account</a>
          </section>
        </main>

        <footer className="panel flex flex-wrap items-center justify-between gap-5 px-5 py-5 sm:px-7"><Logo size={42} /><LegalLinks className="text-muted" /></footer>
      </div>
    </div>
  );
}
