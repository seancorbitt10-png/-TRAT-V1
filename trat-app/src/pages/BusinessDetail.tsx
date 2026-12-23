import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, TriangleAlert } from 'lucide-react';
import { useApp } from '../lib/store';
import { getBusiness } from '../lib/businesses';
import { getPlaybook } from '../lib/playbook';
import { useAgent } from '../lib/useAgent';
import { PlanBadge } from '../components/Badges';
import { iconFor } from '../components/icons';
import { MAX_BUSINESSES, canStart } from '../lib/instances';
import { useAuth } from '../lib/authctx';
import { changeBusinesses, getBilling, type BillingInfo } from '../lib/agent';
import { DESK_PROFILES } from '../lib/desk';
import { businessFee, PREVIEW_BUSINESSES } from '../lib/pricing';
import { SuiteParts } from './Businesses';
import catalog from '../data/catalog.json';

export default function BusinessDetail() {
  const { id = '' } = useParams();
  const b = getBusiness(id);
  const { state, start } = useApp();
  const { kickoff } = useAgent();
  const nav = useNavigate();
  const [focus, setFocus] = useState('');
  const auth = useAuth();
  const [bill, setBill] = useState<BillingInfo | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [buyMsg, setBuyMsg] = useState('');
  const [buying, setBuying] = useState(false);
  const loadBill = async () => { const r = await getBilling(await auth.token()); if (!('error' in r)) setBill(r); };
  useEffect(() => {
    if (auth.enabled && auth.session) void loadBill();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.session?.user.id]);

  if (!b) {
    return (
      <div className="glass p-8">
        <h1 className="text-3xl">Business not found</h1>
        <p className="mt-2 text-muted">This business doesn't exist or was removed.</p>
        <Link to="/businesses" className="btn mt-5">Back to businesses</Link>
      </div>
    );
  }

  const Icon = iconFor(b.icon);
  const ready = !!getPlaybook(b.id) && !b.placeholder;
  const inUse = Object.keys(state.started).length;
  const lawyer = DESK_PROFILES[b.id]?.needsLawyer;
  const fee = businessFee(b.id);
  const copies = Object.entries(state.started).filter(([, i]) => i.bizId === b.id).sort((x, y) => x[1].at.localeCompare(y[1].at));
  // With per-business billing on, each running copy of this business needs a paid copy of it. Without it, a small preview allowance in all.
  const perBiz = !!(bill?.enabled && bill.perBusiness);
  const allowed = perBiz ? Number(bill?.ownedByBusiness?.[b.id] ?? 0) : PREVIEW_BUSINESSES;
  const used = perBiz ? copies.length : inUse;
  const room = canStart(state.started) && used < allowed;
  const mustBuy = perBiz && used >= allowed;
  const forSale = fee !== null && (!perBiz || !!bill?.buyable?.includes(b.id));
  const buy = async () => {
    setBuying(true);
    setBuyMsg('');
    const r = await changeBusinesses(await auth.token(), 'buy', b.id);
    if ('url' in r) { window.location.assign(r.url); return; }
    setBuying(false);
    setConfirm(false);
    if ('ok' in r) { setBuyMsg('Paid. Your new business unlocks as soon as Stripe confirms, usually within a minute.'); setTimeout(() => void loadBill(), 4000); }
    else setBuyMsg(r.error === 'payment_failed' ? 'Stripe could not charge your card, so nothing changed. Update it under Settings > Manage billing.' : 'Stripe could not be reached, so nothing changed. Please try again.');
  };

  const begin = () => {
    const niche = focus.trim() || undefined;
    const inst = start(b.id, niche);
    if (!inst) return;
    setFocus('');
    void kickoff(inst.id, niche ? { 'Who they want to serve': niche.slice(0, 120) } : undefined, inst);
    nav(`/run/${inst.id}`);
  };

  return (
    <div className="flex flex-col gap-4">
      <Link to="/businesses" className="inline-flex w-fit items-center gap-2 font-semibold text-muted no-underline hover:text-fg"><ArrowLeft size={16} aria-hidden /> Businesses</Link>

      {/* Top box. Left empty on purpose beyond the name and icon, so its design can be added here later. */}
      <header className="glass min-h-[170px] p-6 sm:p-8" style={{ ['--tint' as string]: `var(--plan-${b.plan})` }}>
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-3xl" style={{ background: `color-mix(in srgb, var(--plan-${b.plan}) 22%, transparent)`, color: `var(--plan-${b.plan})` }}><Icon size={28} aria-hidden /></span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3"><h1 className="text-[clamp(26px,3vw,38px)] leading-tight">{b.name}</h1><PlanBadge plan={b.plan} /></div>
            </div>
          </div>
        </div>
      </header>

      <section className="glass p-7">
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="text-xl">What it is</h2>
            <p className="mt-2 max-w-[70ch] text-muted">{b.tagline} {b.whatCustomerGets}</p>
          </div>
          {b.id in catalog.suites && (
            <div>
              <h2 className="text-xl">What's in it</h2>
              <p className="mt-2 max-w-[70ch] text-muted">One business, built in parts for the same shops. Only the part marked running now works today. The others are planned and are not built yet.</p>
              <div className="mt-3"><SuiteParts bizId={b.id} detailed /></div>
            </div>
          )}
          <div>
            <h2 className="text-xl">Who does what</h2>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <div className="tile p-4"><h3 className="text-base">You</h3><ul className="m-0 mt-2 flex list-disc flex-col gap-1 pl-5 text-sm text-muted">{catalog.youDo.map((t) => <li key={t}>{t}</li>)}</ul></div>
              <div className="tile p-4"><h3 className="text-base">The AI</h3><ul className="m-0 mt-2 flex list-disc flex-col gap-1 pl-5 text-sm text-muted">{catalog.aiDoes.map((t) => <li key={t}>{t}</li>)}</ul></div>
            </div>
          </div>
          <div>
            <h2 className="text-xl">How it works</h2>
            <ul className="m-0 mt-2 flex list-disc flex-col gap-1.5 pl-5 text-muted">{b.howItMakesMoney.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
          <div>
            <h2 className="text-xl">What you sell</h2>
            <p className="mt-2 max-w-[70ch] text-muted">{b.whatYouSell}</p>
          </div>
        </div>
        <div className="mt-7 flex flex-col gap-3 border-t border-line pt-6 sm:max-w-[460px]">
          {copies.length > 0 && (
            <div>
              <h2 className="text-lg">Your copies of this business</h2>
              <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
                {copies.map(([id, i]) => (
                  <li key={id} className="tile flex items-center gap-3 p-3">
                    <span className="min-w-0 flex-1"><span className="font-bold">{i.name}</span>{i.niche && <span className="block truncate text-sm text-muted">Serving: {i.niche}</span>}</span>
                    <Link to={`/run/${id}`} className="btn">Open</Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="m-0 text-sm text-muted" aria-live="polite">
            {perBiz ? `${used} of this business running, ${allowed} paid for.` : `${inUse} of ${Math.min(allowed, MAX_BUSINESSES)} businesses in use while billing is off.`} You can run the same business more than once, each in its own area.
          </p>
          <p className="m-0 text-sm">{fee !== null ? <><strong>${fee} a month</strong> for each copy you run.</> : 'Not for sale yet.'} Cancel any time from Settings. Nothing here promises income: you still need clients who decide to pay you.</p>
          {lawyer && <p className="m-0 text-sm" role="note"><strong>Not for sale yet.</strong> {lawyer}</p>}
          {b.startQuestion && ready && room && (
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">{b.startQuestion.label}</span>
              <input className="field w-full" value={focus} maxLength={120} placeholder={b.startQuestion.placeholder} onChange={(e) => setFocus(e.target.value)} />
            </label>
          )}
          {mustBuy ? (
            confirm ? (
              <div className="tile flex flex-col gap-2 p-3">
                <p className="m-0 text-sm">{bill?.subscribed ? `This adds $${fee} a month to your $TRAT bill. Stripe charges your saved card now for the rest of this month.` : `You'll pay $${fee} a month on Stripe's own page.`}</p>
                <div className="flex gap-2"><button className="btn btn-primary" disabled={buying} onClick={() => void buy()}>{buying ? 'Working…' : bill?.subscribed ? `Yes, add it for $${fee}/month` : 'Continue to Stripe'}</button><button className="btn" onClick={() => setConfirm(false)}>Cancel</button></div>
              </div>
            ) : (
              <button className="btn btn-primary" disabled={!ready || !!lawyer || !forSale || buying} onClick={() => setConfirm(true)}>{lawyer ? 'Waiting on legal review' : !forSale ? 'Not for sale yet' : `Buy this business, $${fee}/month`}</button>
            )
          ) : (
            <button className="btn btn-primary" disabled={!ready || !room} aria-describedby={!room ? 'cap-note' : undefined} onClick={begin}>
              {!ready ? 'Not available yet' : copies.length ? 'Start another copy' : 'Start business'}
            </button>
          )}
          {buyMsg && <p className="m-0 text-sm" role="status">{buyMsg}</p>}
          {ready && !room && !mustBuy && <p id="cap-note" className="m-0 text-sm text-muted">You're using every business your account allows right now. Remove one to start another.</p>}
        </div>
      </section>


      <section className="glass flex gap-4 !rounded-[22px] p-5" style={{ borderColor: 'color-mix(in srgb, var(--plan-pro) 45%, var(--line))' }}>
        <TriangleAlert className="mt-0.5 shrink-0" size={20} style={{ color: 'var(--plan-pro)' }} aria-hidden />
        <p className="m-0"><span className="font-bold">No guarantees.</span> Nothing here predicts what you will earn, and most new businesses earn little or nothing at first. The AI does the work inside the accounts you set up. You create accounts, handle payments and approve anything that goes out in your name.</p>
      </section>
    </div>
  );
}
