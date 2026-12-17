import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PhoneMissed, MessageSquare, BellRing } from 'lucide-react';
import { Logo } from '../components/Logo';
import { TopoBackground } from '../components/TopoBackground';
import { sendShopRequest, type ShopRequestForm } from '../lib/leads';

const ERR: Record<string, string> = {
  not_configured: "We're not taking requests online yet. Please check back soon.",
  consent_required: 'Please tick the box so we may contact you.',
  contact_required: 'Add a phone number or an email so we can reach you.',
  bad_request: 'Please check your business name, your name and your email.',
  rate_limited: 'Too many requests from here. Please try again later.',
  network: "We couldn't reach the server. Check your connection and try again.",
};
const empty: ShopRequestForm = { business_name: '', contact_name: '', phone: '', email: '', trade: '', area: '', message: '', consent: false, company_site: '' };

/** Public page for home-service shops. No sign-in. A request goes to $TRAT, which passes it to one operator nearby. */
export default function ForShops() {
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  const set = (k: keyof ShopRequestForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErr('');
    const r = await sendShopRequest(f);
    setBusy(false);
    if (r === 'ok') setDone(true);
    else setErr(ERR[r] ?? 'Something went wrong. Please try again later.');
  };
  return (
    <div className="relative min-h-dvh">
      <TopoBackground />
      <main className="relative mx-auto flex max-w-3xl flex-col gap-5 px-5 py-10">
        <Logo size={34} />
        <section className="glass p-7 sm:p-9">
          <h1 className="text-[clamp(30px,4.5vw,50px)] leading-tight">Missed a call? <span className="gold-text">Text them back in a minute.</span></h1>
          <p className="mt-4 max-w-[60ch] text-muted">For HVAC, plumbing, electrical and roofing shops. When you can't pick up, the caller gets a text from your shop right away, answers a few questions, and you get an alert with what they need.</p>
          <ul className="m-0 mt-6 grid list-none gap-3 p-0 sm:grid-cols-3">
            <li className="tile p-4"><PhoneMissed size={20} aria-hidden className="text-gold" /><p className="m-0 mt-2 text-sm">Your calls ring as usual. Only unanswered calls are forwarded.</p></li>
            <li className="tile p-4"><MessageSquare size={20} aria-hidden className="text-gold" /><p className="m-0 mt-2 text-sm">The text uses only facts you approve: hours, services, area. No made-up prices.</p></li>
            <li className="tile p-4"><BellRing size={20} aria-hidden className="text-gold" /><p className="m-0 mt-2 text-sm">You get the caller's need and number, and urgent jobs are flagged.</p></li>
          </ul>
        </section>

        <section className="glass p-7 sm:p-9" aria-labelledby="ask">
          <h2 id="ask" className="text-2xl">Ask for a free demo</h2>
          {done ? (
            <p className="mt-3" role="status">Thanks! Someone near you will be in touch. You can ask us to stop contacting you at any time.</p>
          ) : (
            <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={submit} noValidate>
              <label className="text-sm"><span className="mb-1 block font-semibold">Business name</span><input className="field w-full" required maxLength={120} value={f.business_name} onChange={set('business_name')} autoComplete="organization" /></label>
              <label className="text-sm"><span className="mb-1 block font-semibold">Your name</span><input className="field w-full" required maxLength={80} value={f.contact_name} onChange={set('contact_name')} autoComplete="name" /></label>
              <label className="text-sm"><span className="mb-1 block font-semibold">Phone</span><input className="field w-full" maxLength={30} inputMode="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
              <label className="text-sm"><span className="mb-1 block font-semibold">Email</span><input className="field w-full" type="email" maxLength={200} value={f.email} onChange={set('email')} autoComplete="email" /></label>
              <label className="text-sm"><span className="mb-1 block font-semibold">Trade</span><input className="field w-full" maxLength={60} value={f.trade} onChange={set('trade')} placeholder="HVAC, plumbing…" /></label>
              <label className="text-sm"><span className="mb-1 block font-semibold">Where you work</span><input className="field w-full" maxLength={120} value={f.area} onChange={set('area')} placeholder="Town or ZIP" /></label>
              <label className="text-sm sm:col-span-2"><span className="mb-1 block font-semibold">Anything else (optional)</span><textarea className="field min-h-20 w-full" maxLength={1000} value={f.message} onChange={set('message')} /></label>
              <label className="absolute -left-[9999px]" aria-hidden="true">Company site<input tabIndex={-1} autoComplete="off" value={f.company_site} onChange={set('company_site')} /></label>
              <label className="flex items-start gap-2 text-sm sm:col-span-2">
                <input type="checkbox" className="mt-1" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />
                <span>You may contact me by phone or email about missed-call recovery. I can ask you to stop at any time.</span>
              </label>
              {err && <p className="m-0 text-sm sm:col-span-2" role="alert">{err}</p>}
              <button className="btn btn-primary sm:col-span-2" disabled={busy}>{busy ? 'Sending…' : 'Ask for a demo'}</button>
              <p className="m-0 text-xs text-faint sm:col-span-2">We pass your request to one person near you who runs the service. See our <Link to="/legal/privacy" className="underline">privacy notice</Link>.</p>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
