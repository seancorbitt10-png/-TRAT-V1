import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../lib/store';
import { useAuth } from '../lib/authctx';
import { billingPage, getBilling, type BillingInfo } from '../lib/agent';
import { PLAN_FEE, PRICES_ARE_PLACEHOLDERS } from '../lib/pricing';
import { PLAN_LABEL, PLAN_ORDER, type PlanId } from '../types';

const isPlan = (p: unknown): p is PlanId => typeof p === 'string' && (PLAN_ORDER as string[]).includes(p);

/**
 * The Plan section. While Stripe isn't set up it keeps the prototype switch. Once it is, the plan shown is the
 * one the server holds (set only by Stripe's signed webhook), and paying or changing plan happens on Stripe's own pages.
 */
export function PlanBilling() {
  const { state, set } = useApp();
  const auth = useAuth();
  const { search } = useLocation();
  const [info, setInfo] = useState<BillingInfo | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const back = new URLSearchParams(search).get('billing');

  useEffect(() => {
    if (!auth.session) return;
    let live = true;
    void auth.token().then(getBilling).then((r) => {
      if (!live || 'error' in r) return;
      setInfo(r);
      if (r.enabled && isPlan(r.plan) && r.plan !== state.plan) set({ plan: r.plan });
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.session?.user.id]);

  const go = async (op: 'checkout' | 'portal', plan?: PlanId) => {
    setBusy(plan || op);
    setMsg('');
    const r = await billingPage(await auth.token(), op, plan);
    if ('url' in r) { window.location.assign(r.url); return; }
    setBusy('');
    setMsg(r.error === 'already_subscribed' ? 'You already have a plan. Use Manage billing to change it.' : 'Stripe could not be reached, so nothing changed. Please try again.');
  };

  if (!info?.enabled) {
    return (
      <>
        <p className="m-0 max-w-[64ch] text-muted">Prototype only. Billing isn't connected yet, so this just changes which businesses unlock.</p>
        <div className="tile flex w-fit flex-wrap p-1" role="group" aria-label="Plan">
          {PLAN_ORDER.map((p) => (
            <button key={p} className="chip !h-10 !px-5" aria-pressed={state.plan === p} onClick={() => set({ plan: p })}>
              <span className="size-2 rounded-full" style={{ background: `var(--plan-${p})` }} /> {PLAN_LABEL[p]}
            </button>
          ))}
        </div>
      </>
    );
  }

  const current = isPlan(info.plan) ? info.plan : 'free';
  const buyable = (info.plans || []).filter(isPlan);
  return (
    <>
      <p className="m-0">Your plan: <strong>{PLAN_LABEL[current]}</strong>{info.status && info.status !== 'active' ? ` (${info.status.replace('_', ' ')})` : ''}</p>
      {back === 'done' && <p className="m-0 text-sm" role="status">Thanks. Your plan changes as soon as Stripe confirms the payment, usually within a minute.</p>}
      {back === 'cancelled' && <p className="m-0 text-sm" role="status">Checkout was cancelled, so nothing was charged.</p>}
      {info.subscribed ? (
        <div>
          <button className="btn" disabled={!!busy} onClick={() => void go('portal')}>{busy ? 'Opening Stripe…' : 'Manage billing'}</button>
          <p className="mt-2 text-sm text-muted">Change plan, update your card, see invoices or cancel on Stripe's page.</p>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          {buyable.map((p) => (
            <button key={p} className="btn" disabled={!!busy} onClick={() => void go('checkout', p)}>
              {busy === p ? 'Opening Stripe…' : `Choose ${PLAN_LABEL[p]}, $${PLAN_FEE[p]}/month`}
            </button>
          ))}
        </div>
      )}
      <p className="m-0 text-sm text-muted">You pay on Stripe's own page. $TRAT never sees your card.{PRICES_ARE_PLACEHOLDERS ? ' The prices shown here are not final; Stripe charges the price set there.' : ''}</p>
      {msg && <p className="m-0 text-sm" role="alert">{msg}</p>}
    </>
  );
}
