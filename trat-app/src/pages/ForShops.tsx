import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PublicShell, Sheet } from '../components/PublicShell';
import { Label } from '../components/ui';
import { iconFor } from '../components/icons';
import { sendShopRequest, type ShopRequestForm } from '../lib/leads';
import { BUSINESSES, getBusiness } from '../lib/businesses';
import { DESK_PROFILES } from '../lib/desk';
import { US_STATES } from '../lib/campaign';

const ERR: Record<string, string> = {
  not_configured: "We're not taking requests online yet. Please check back soon.",
  consent_required: 'Please tick the box so we may contact you.',
  contact_required: 'Add a phone number or an email so we can reach you.',
  bad_request: 'Please check your business name, your name and your email.',
  rate_limited: 'Too many requests from here. Please try again later.',
  network: "We couldn't reach the server. Check your connection and try again.",
};
/** What each service says to the shop owner it is for. Only things the service really does. */
const COPY: Record<string, { who: string; head: string; text: string; does: string[] }> = {
  'commercial-roofing': { who: 'Commercial roofers', head: 'Keep every open bid moving', text: 'Property managers take weeks to decide, and the roofer who keeps in touch stays in the running. We answer each inspection request within minutes and check in on every open bid until they decide.', does: ['Answers inspection and bid requests by email', 'Checks in on open bids after 3, 7, 14 and 30 days', 'Tells you right away about leaks and storm damage'] },
  'commercial-cleaning': { who: 'Commercial cleaning companies', head: 'Follow up on every walk-through', text: 'We answer each quote request within minutes, offer a walk-through, and keep following up after your proposal until the contract is signed or declined.', does: ['Answers quote requests by email', 'Collects the building size, type and schedule', 'Follows up on proposals so you do not have to'] },
  'commercial-maintenance': { who: 'Commercial HVAC and plumbing companies', head: 'Follow up on every service agreement', text: 'We answer agreement questions within minutes and keep checking in on the renewals and proposals you send us until the building decides.', does: ['Answers service agreement questions by email', 'Checks in on renewals and open proposals', 'Passes on anything that is down or leaking at once'] },
  'collision-follow-up': { who: 'Collision and body shops', head: 'Follow up on every repair estimate', text: 'Drivers get an estimate and then go quiet. We write to them after each estimate you send us, and check in politely until they schedule or say no.', does: ['Writes to the driver after each estimate', 'Answers simple questions from your own details', 'Never talks about fault or what insurance pays'] },
  'med-spa-replies': { who: 'Med spas', head: 'Answer every consult request the same hour', text: 'We answer consult requests day or night with your booking link and follow up until the person books or says no.', does: ['Answers consult requests by email', 'Never gives medical advice', 'Shares only the prices you list'] },
  'paid-lead-replies': { who: 'Contractors who buy leads', head: 'Answer the leads you already pay for', text: 'Homeowners often book the first contractor who answers. We reply to each lead within minutes, day or night, and follow up until they book or say no.', does: ['Answers Angi, Thumbtack, Google and website leads by email', 'Gives your booking link or phone number', 'Alerts you at once about emergencies'] },
};
const open = BUSINESSES.filter((b) => !DESK_PROFILES[b.id]?.needsLawyer);

/** Public pages for shop owners: a list of the services, and one page for each with a short form. No sign-in. */
export default function ForShops() {
  const { biz = '' } = useParams();
  const b = getBusiness(biz);
  if (b && COPY[b.id] && open.includes(b)) return <Service key={b.id} id={b.id} />;
  return (
    <PublicShell wide intro={<div><h1 className="max-w-[16ch] text-[clamp(36px,6vw,64px)]">Never leave a customer waiting</h1><p className="m-0 mt-4 max-w-[58ch] text-[17px] leading-relaxed text-muted">An assistant that answers your customers by email within minutes and follows up politely, using only the facts you give it. Pick the one for your business.</p></div>}>
      <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2">
        {open.map((x) => {
          const Icon = iconFor(x.icon);
          return (
            <li key={x.id}>
              <Link to={`/for-shops/${x.id}`} className="card biz-card group grid h-full grid-cols-[34px_1fr_auto] items-center gap-x-5 p-6 no-underline">
                <Icon size={32} strokeWidth={1.9} aria-hidden />
                <span className="min-w-0"><span className="block text-[21px] font-bold leading-tight">{COPY[x.id].who}</span><span className="mt-1 block text-muted">{COPY[x.id].head}.</span></span>
                <ArrowRight size={22} aria-hidden className="transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
              </Link>
            </li>
          );
        })}
      </ul>
    </PublicShell>
  );
}

function Service({ id }: { id: string }) {
  const c = COPY[id];
  const [params] = useSearchParams();
  // An ad's link carries ?ad=1 and where it ran; a plain link carries nothing. In the hash router these sit after the #.
  const outer = new URLSearchParams(window.location.search);
  const q = (k: string) => params.get(k) ?? outer.get(k) ?? '';
  const [f, setF] = useState<ShopRequestForm>({ business_name: '', contact_name: '', phone: '', email: '', trade: c.who, area: '', message: '', consent: false, company_site: '', business_id: id, state: '', website: '', source: q('src') || q('utm_source'), ad: q('ad') === '1' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  const set = (k: keyof ShopRequestForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <PublicShell wide intro={undefined}>
      <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[1fr_440px]">
        <div className="px-1 lg:pt-6">
          <p className="m-0 font-semibold text-purple-text">{c.who}</p>
          <h1 className="mt-3 text-[clamp(36px,5.4vw,62px)]">{c.head}</h1>
          <p className="m-0 mt-5 max-w-[52ch] text-[17px] leading-relaxed text-muted">{c.text}</p>
          <ul className="rule m-0 mt-7 max-w-[560px] list-none border-y border-line p-0">{c.does.map((x) => <li key={x} className="py-3">{x}</li>)}</ul>
          <p className="m-0 mt-5 max-w-[56ch] text-muted">An AI writes the answers, using only the facts you give it. It never makes up prices. We can't promise it wins you more work.</p>
          <Link to="/for-shops" className="link mt-6 inline-block">See the other services</Link>
        </div>
        <Sheet>
          {done ? (
            <div role="status"><h2 className="text-[26px]">Thanks, we have it</h2><p className="m-0 mt-3">One person who runs this service near you will be in touch. You can ask them to stop at any time.</p></div>
          ) : (
            <form className="grid gap-4 sm:grid-cols-2" noValidate onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setErr('');
              if (!f.state) return setErr('Pick your state so we can find someone near you.');
              setBusy(true);
              const r = await sendShopRequest(f);
              setBusy(false);
              if (r === 'ok') setDone(true);
              else setErr(ERR[r] ?? 'Something went wrong. Please try again later.');
            }}>
              <h2 className="text-[26px] sm:col-span-2">See how it would work for you</h2>
              <Label className="sm:col-span-2" text="Business name"><input className="field w-full" required maxLength={120} value={f.business_name} onChange={set('business_name')} autoComplete="organization" /></Label>
              <Label className="sm:col-span-2" text="Your name"><input className="field w-full" required maxLength={80} value={f.contact_name} onChange={set('contact_name')} autoComplete="name" /></Label>
              <Label text="Email"><input className="field w-full" type="email" maxLength={200} value={f.email} onChange={set('email')} autoComplete="email" /></Label>
              <Label text="Phone"><input className="field w-full" maxLength={30} inputMode="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></Label>
              <Label text="City"><input className="field w-full" maxLength={120} value={f.area} onChange={set('area')} autoComplete="address-level2" /></Label>
              <Label text="State"><select className="field w-full" value={f.state} onChange={set('state')} autoComplete="address-level1"><option value="">Pick one</option>{Object.entries(US_STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Label>
              <Label className="sm:col-span-2" text={<>What would help most? <span className="font-normal text-muted">(optional)</span></>}><textarea className="field w-full" rows={3} maxLength={1000} value={f.message} onChange={set('message')} /></Label>
              <label className="absolute -left-[9999px]" aria-hidden="true">Company site<input tabIndex={-1} autoComplete="off" value={f.company_site} onChange={set('company_site')} /></label>
              <label className="flex items-start gap-3 sm:col-span-2"><input type="checkbox" className="mt-0.5 shrink-0" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} /><span>You may contact me by phone or email about this service. I can ask you to stop at any time.</span></label>
              {err && <p className="m-0 font-bold text-neg sm:col-span-2" role="alert">{err}</p>}
              <button className="btn btn-primary btn-lg sm:col-span-2" disabled={busy}>{busy ? 'Sending…' : 'Ask someone to contact me'}</button>
              <p className="m-0 text-sm text-muted sm:col-span-2">We pass your request to one person who runs the service in your state. See the <Link to="/legal/privacy" className="link">privacy policy</Link>.</p>
            </form>
          )}
        </Sheet>
      </div>
    </PublicShell>
  );
}
