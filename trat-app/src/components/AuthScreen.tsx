import { useState } from 'react';
import { Bot, Clock, Eye, EyeOff, KeyRound, Rocket } from 'lucide-react';
import { resetPassword, signedInHereBefore, signIn, signUp } from '../lib/auth';
import { useAuth } from '../lib/authctx';
import { LegalLinks } from '../pages/Legal';
import { Logo } from './Logo';
import { TopoBackground } from './TopoBackground';
import catalog from '../data/catalog.json';
import { BUSINESSES } from '../lib/businesses';

const HOW = [
  { Icon: KeyRound, title: 'You set it up', text: 'Pick a business, create its accounts and set up billing. Anything that goes out in your name waits for your approval.' },
  { Icon: Bot, title: 'The AI runs it', text: 'The AI finds local businesses that fit, sends the emails you approved, answers replies, sets up each client and does the daily work.' },
  { Icon: Rocket, title: 'You own it', text: 'The clients, the price and the business are yours. You can pause the AI at any time.' },
];

/** The public front page: what $TRAT is, which businesses are open, and the sign-in form. */
function Pitch() {
  return (
    <section className="flex flex-col gap-5" aria-labelledby="pitch">
      <Logo size={36} />
      <div>
        <h1 id="pitch" className="text-[clamp(32px,4.6vw,56px)] leading-[1.05] tracking-[-0.03em]">Launch and own an <span className="gold-text">AI‑run service business.</span></h1>
        <p className="mt-4 max-w-[58ch] text-lg text-muted">$TRAT gives you a business an AI runs for local companies. You do the setup once. The AI does the work after that.</p>
      </div>
      <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-3">
        {HOW.map(({ Icon, title, text }, i) => (
          <li key={title} className="glass !rounded-[22px] p-4">
            <Icon size={20} aria-hidden className="text-gold" />
            <h2 className="mt-2 text-base"><span className="sr-only">Step {i + 1}: </span>{title}</h2>
            <p className="m-0 mt-1 text-sm text-muted">{text}</p>
          </li>
        ))}
      </ol>
      <div className="glass !rounded-[22px] p-5">
        <h2 className="text-lg">Open now: <span className="gold-text">six AI desks for local businesses</span></h2>
        <p className="m-0 mt-1 text-sm text-muted">Each one answers a kind of business's leads within minutes and follows up until the customer books or says no.</p>
        <ul className="m-0 mt-2 grid list-none gap-x-4 gap-y-1 p-0 text-sm sm:grid-cols-2">
          {BUSINESSES.map((b) => <li key={b.id} className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-[var(--gold)]" aria-hidden />{b.name}</li>)}
        </ul>
        <h2 className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-muted"><Clock size={14} aria-hidden /> Coming soon</h2>
        <ul className="m-0 mt-2 flex list-none flex-wrap gap-2 p-0">
          {catalog.comingSoon.map((c) => <li key={c.id} className="tile !rounded-full px-3 py-1.5 text-sm">{c.name}</li>)}
        </ul>
        <p className="m-0 mt-3 text-xs text-faint">{catalog.openRule}</p>
      </div>
      <p className="m-0 max-w-[62ch] text-sm text-muted"><span className="font-semibold text-fg">No income promises.</span> A business still needs clients who decide to pay, and most new businesses earn little or nothing at first. $TRAT does the work. It can't promise results.</p>
      <p className="m-0 text-sm text-muted">Browsing is free. You pay for each business you run, and you can run as many as you like.</p>
    </section>
  );
}

type Mode = 'in' | 'up';

/** Shown instead of the app when sign-in is turned on and nobody is signed in. */
export function AuthScreen() {
  const { setSession, linkNote } = useAuth();
  const [mode, setMode] = useState<Mode>(() => (signedInHereBefore() || linkNote ? 'in' : 'up'));
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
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
    <div className="relative min-h-full">
      <TopoBackground />
      <div className="relative mx-auto grid max-w-6xl items-start gap-8 px-5 py-10 lg:grid-cols-[1fr_420px] lg:py-16">
      <Pitch />
      <form className="glass w-full max-w-[420px] justify-self-center p-7 lg:sticky lg:top-10" onSubmit={(ev) => { ev.preventDefault(); void submit(); }}>
        <h2 className="text-3xl font-black tracking-[-0.04em]">{mode === 'in' ? 'Welcome back' : 'Get started'}</h2>
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-full border border-line p-1" role="tablist" aria-label="Create an account or sign in">
          {(['up', 'in'] as Mode[]).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} className={`btn !rounded-full ${mode === m ? 'pill-on' : ''}`} onClick={() => switchTo(m)}>
              {m === 'up' ? 'Create account' : 'Sign in'}
            </button>
          ))}
        </div>
        <p className="mt-4 text-muted">{mode === 'in' ? 'Sign in to pick up where you left off.' : 'Make your account to launch your first business. Your shops and chats are saved to it.'}</p>
        <label className="mt-4 block"><span className="mb-1 block text-sm font-semibold">Email</span><input className="field w-full" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="mt-3 block">
          <span className="mb-1 block text-sm font-semibold">{mode === 'up' ? 'Choose a password (8 or more characters)' : 'Password'}</span>
          <span className="flex gap-2">
            <input className="field w-full" type={show ? 'text' : 'password'} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pw} onChange={(e) => setPw(e.target.value)} />
            <button type="button" className="btn shrink-0" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow(!show)}>
              {show ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
            </button>
          </span>
        </label>
        {mode === 'up' && (
          <label className="mt-4 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={age} onChange={(e) => setAge(e.target.checked)} /> <span>I am 13 or older.</span></label>
        )}
        {err && <p className="m-0 mt-4 text-sm font-semibold" role="alert" style={{ color: 'var(--neg, #ff6b6b)' }}>{err}</p>}
        {note && <p className="m-0 mt-4 text-sm font-semibold" role="status">{note}</p>}
        <button className="btn btn-primary mt-5 w-full" disabled={busy}>{busy ? 'One moment...' : mode === 'in' ? 'Sign in' : 'Create account'}</button>
        {mode === 'in' && (
          <div className="mt-4 text-sm">
            <button type="button" className="underline" onClick={() => { const e = email.trim(); if (!e) return setErr('Type your email first.'); setErr(''); setMsg('Sending…'); void resetPassword(e).then((r) => { if ('error' in r) { setMsg(''); setErr(r.error); } else setMsg('If that email has an account, a reset link is on its way. It can take a few minutes, and Gmail may add it to an earlier reset email in the same conversation.'); }); }}>Forgot password?</button>
          </div>
        )}
        <LegalLinks className="mt-5 border-t border-line pt-4 text-muted" />
      </form>
      </div>
    </div>
  );
}
