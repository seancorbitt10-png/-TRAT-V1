import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '../lib/store';
import { getBusiness } from '../lib/businesses';
import { getPlaybook } from '../lib/playbook';
import { useAgent } from '../lib/useAgent';
import { MAX_BUSINESSES, canStart } from '../lib/instances';
import { useAuth } from '../lib/authctx';
import { useDesk } from '../lib/deskctx';
import { saveCopy } from '../lib/deskApi';
import { changeBusinesses, getBilling, type BillingInfo } from '../lib/agent';
import { DESK_PROFILES } from '../lib/desk';
import { BUSINESS_CAPS, businessFee, deskCapFor, DESK_CAPS, PLANNED_CUT, PREVIEW_BUSINESSES } from '../lib/pricing';
import { COMMON_PRICES } from '../lib/campaign';
import { iconFor } from '../components/icons';
import { shortFor } from '../components/BizCert';
import { Rosette } from '../components/Rosette';
import { Notice } from '../components/ui';
import { NotFoundBody } from './NotFound';
import catalog from '../data/catalog.json';

const BUY_ERR: Record<string, string> = {
  payment_failed: 'Stripe could not charge your card, so nothing changed. Update it under Settings, Manage billing.',
  not_for_sale: 'This business is not for sale yet.',
  needs_lawyer: 'This business is not for sale until a lawyer has reviewed it.',
};

export default function BusinessDetail() {
  const { id = '' } = useParams();
  const b = getBusiness(id);
  const { state, start } = useApp();
  const { kickoff } = useAgent();
  const { reload } = useDesk();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const back = params.get('billing');
  const auth = useAuth();
  const [bill, setBill] = useState<BillingInfo | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [buyMsg, setBuyMsg] = useState('');
  const [buying, setBuying] = useState(false);
  const tries = useRef(0);
  const loadBill = async () => { const r = await getBilling(await auth.token()); if (!('error' in r)) setBill(r); };
  useEffect(() => {
    if (auth.enabled && auth.session) void loadBill();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.session?.user.id]);

  const copies = Object.entries(state.started).filter(([, i]) => i.bizId === id).sort((x, y) => x[1].at.localeCompare(y[1].at));
  const inUse = Object.keys(state.started).length;
  // With billing on, each running copy needs a paid copy of this business. Without it, a small preview allowance in all.
  const perBiz = !!(bill?.enabled && bill.perBusiness);
  const allowed = perBiz ? Number(bill?.ownedByBusiness?.[id] ?? 0) : PREVIEW_BUSINESSES;
  const used = perBiz ? copies.length : inUse;
  const room = canStart(state.started) && used < allowed;
  const mustBuy = perBiz && used >= allowed;

  // Coming back from Stripe: the payment reaches $TRAT a moment later, so look again until it has.
  useEffect(() => {
    if (back !== 'done' || !perBiz || !mustBuy || tries.current >= 20) return;
    const t = window.setTimeout(() => { tries.current++; void loadBill(); }, 3000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [back, bill]);

  if (!b) return <div className="panel p-7"><NotFoundBody /></div>;

  const Icon = iconFor(b.icon);
  const p = DESK_PROFILES[b.id];
  const ready = !!getPlaybook(b.id) && !b.placeholder;
  const lawyer = p?.needsLawyer;
  const fee = businessFee(b.id);
  const forSale = fee !== null && !lawyer && (!perBiz || !!bill?.buyable?.includes(b.id));
  const cap = DESK_CAPS[b.id]?.leadsPerClientPerMonth;
  const buy = async () => {
    setBuying(true);
    setBuyMsg('');
    const r = await changeBusinesses(await auth.token(), 'buy', b.id);
    if ('url' in r) { window.location.assign(r.url); return; }
    setBuying(false);
    setConfirm(false);
    if ('ok' in r) { setBuyMsg('Paid. Your business unlocks as soon as Stripe confirms it, usually within a minute.'); setTimeout(() => void loadBill(), 4000); }
    else setBuyMsg(BUY_ERR[r.error] ?? 'Stripe could not be reached, so nothing changed. Please try again.');
  };
  const begin = async () => {
    const inst = start(b.id);
    if (!inst) return;
    void kickoff(inst.id, undefined, inst);
    nav(`/run/${inst.id}`);
    if (auth.session) { await saveCopy(await auth.token(), { instanceId: inst.id, bizId: b.id }); void reload(); }
  };

  return (
    <>
      <Link to="/businesses" className="inline-flex w-fit items-center gap-2 font-bold no-underline hover:underline"><ArrowLeft size={17} aria-hidden /> All businesses</Link>
      <div className="grid items-start gap-7 lg:grid-cols-[1fr_360px] lg:grid-rows-[auto_1fr]">
          <header className="min-w-0">
            <Icon size={28} aria-hidden />
            <h1 className="mt-4">{b.name}</h1>
            <p className="m-0 mt-3 max-w-[58ch] text-[18px] leading-relaxed text-muted">{shortFor(b)} You sell it to {b.category.toLowerCase().replace('hvac', 'HVAC')} for a monthly price you set.</p>
          </header>
        <aside className="cert lg:sticky lg:top-2 lg:col-start-2 lg:row-span-2 lg:row-start-1" aria-label="Run this business">
          <Rosette seed={b.id} className="absolute -right-20 -top-20 w-72 max-w-none" />
          <div className="relative z-[1] p-6">
            {fee !== null ? <p className="m-0"><span className="num text-[44px] leading-none">${fee}</span> <span className="text-muted">a month for each copy</span></p> : <p className="m-0 text-xl font-bold">Not priced yet</p>}
            <ul className="rule m-0 mt-5 list-none border-y border-line p-0 text-[15px]">
              <li className="py-2">Up to {BUSINESS_CAPS.clients} clients in each copy</li>
              <li className="py-2 tabular">{deskCapFor(b.id).toLocaleString('en-US')} AI messages a month{cap ? `, for up to ${cap} leads per client` : ''}</li>
              <li className="py-2">One sending inbox of its own</li>
              <li className="py-2">Cancel any time in Settings</li>
            </ul>

            {back === 'done' && mustBuy && <p className="m-0 mt-4" role="status">Thanks. Waiting for Stripe to confirm the payment…</p>}
            {back === 'done' && !mustBuy && perBiz && <p className="m-0 mt-4 font-bold" role="status">It's yours. Start it below.</p>}
            {back === 'cancelled' && <p className="m-0 mt-4" role="status">You left the checkout, so nothing was charged.</p>}
            {lawyer && <div className="mt-4"><Notice tone="warn" title="Not for sale yet">{lawyer}</Notice></div>}

            <div className="mt-5 flex flex-col gap-2.5">
              {mustBuy ? (
                confirm ? (
                  <>
                    <p className="m-0">{bill?.subscribed ? `This adds $${fee} a month to your $TRAT bill. Stripe charges your saved card now for the rest of this month.` : `You pay $${fee} a month on Stripe's own page. $TRAT never sees your card.`}</p>
                    <button className="btn btn-primary btn-lg" disabled={buying} onClick={() => void buy()}>{buying ? 'One moment…' : bill?.subscribed ? `Yes, add it for $${fee} a month` : 'Continue to Stripe'}</button>
                    <button className="btn" onClick={() => setConfirm(false)}>Not now</button>
                  </>
                ) : (
                  <button className="btn btn-primary btn-lg" disabled={!ready || !forSale || buying} onClick={() => setConfirm(true)}>{lawyer ? 'Waiting for legal review' : !forSale ? 'Not for sale yet' : copies.length ? 'Buy another copy' : 'Buy this business'}</button>
                )
              ) : (
                <button className="btn btn-primary btn-lg" disabled={!ready || !room || !!lawyer} aria-describedby={!room ? 'cap-note' : undefined} onClick={() => void begin()}>
                  {!ready ? 'Not available yet' : lawyer ? 'Waiting for legal review' : copies.length ? 'Start another copy' : 'Start this business'}
                </button>
              )}
              {buyMsg && <p className="m-0" role="status">{buyMsg}</p>}
              {ready && !room && !mustBuy && <p id="cap-note" className="m-0 text-sm text-muted">You're using every business your account allows right now. Remove one to start another.</p>}
              {!perBiz && !lawyer && <p className="m-0 text-sm text-muted">Billing isn't switched on yet, so you can try {Math.min(allowed, MAX_BUSINESSES)} businesses for free. You have {inUse}.</p>}
              <p className="m-0 text-sm text-muted">No income is promised. You still need clients who decide to pay you.</p>
            </div>

            {copies.length > 0 && (
              <div className="mt-5 border-t border-line pt-4">
                <h3>Yours</h3>
                <ul className="rule m-0 mt-1 list-none p-0">
                  {copies.map(([cid, i]) => <li key={cid} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0 truncate">{i.name}</span><Link to={`/run/${cid}`} className="link font-bold">Open</Link></li>)}
                </ul>
              </div>
            )}
          </div>
        </aside>
        <div className="flex min-w-0 flex-col gap-8">
          <section>
            <h2>What your client gets</h2>
            <p className="m-0 mt-2 max-w-[66ch]">{b.whatCustomerGets}</p>
          </section>
          <section>
            <h2>Who does what</h2>
            <div className="mt-3 grid gap-x-10 gap-y-5 sm:grid-cols-2">
              <div><h3>The AI</h3><ul className="rule m-0 mt-2 list-none p-0">{catalog.aiDoes.map((t) => <li key={t} className="py-2 text-muted">{t}</li>)}</ul></div>
              <div><h3>You</h3><ul className="rule m-0 mt-2 list-none p-0">{catalog.youDo.map((t) => <li key={t} className="py-2 text-muted">{t}</li>)}</ul></div>
            </div>
          </section>
          <section>
            <h2>Where the money goes</h2>
            <dl className="rule m-0 mt-2">
              {[
                ['Your clients pay you', `The monthly price you set, into your own Stripe account. We suggest starting around $${COMMON_PRICES[b.id] ?? 249}. Whether a client pays it is up to them.`],
                ['You pay $TRAT', `${fee !== null ? `$${fee} a month for each copy you run` : 'A monthly fee for each copy you run'}, plus ${Math.round(PLANNED_CUT * 100)}% of what your clients pay you.`],
                ['Stripe charges you', "Its normal card fee on each client's payment."],
              ].map(([k, v]) => <div key={k} className="grid gap-x-6 gap-y-0.5 py-3 sm:grid-cols-[190px_1fr]"><dt className="font-bold">{k}</dt><dd className="m-0 text-muted">{v}</dd></div>)}
            </dl>
          </section>
          <section>
            <h2>What can go wrong</h2>
            <ul className="rule m-0 mt-2 max-w-[70ch] list-none p-0">{b.risks.map((t) => <li key={t} className="py-2.5 text-muted">{t}</li>)}</ul>
          </section>
        </div>
      </div>
    </>
  );
}
