import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../lib/authctx';
import { billingPage, getBilling, type BillingInfo } from '../lib/agent';
import { BUSINESS_FEES, LOWEST_BUSINESS_FEE, PREVIEW_BUSINESSES } from '../lib/pricing';
import { getBusiness } from '../lib/businesses';

/** What the person pays $TRAT for. Paying, changing the card and cancelling all happen on Stripe's own pages. */
export function PlanBilling() {
  const auth = useAuth();
  const { search } = useLocation();
  const [info, setInfo] = useState<BillingInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const back = new URLSearchParams(search).get('billing');

  useEffect(() => {
    if (!auth.session) return;
    let live = true;
    void auth.token().then(getBilling).then((r) => { if (live && !('error' in r)) setInfo(r); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.session?.user.id]);

  const manage = async () => {
    setBusy(true);
    setMsg('');
    const r = await billingPage(await auth.token(), 'portal');
    if ('url' in r) { window.location.assign(r.url); return; }
    setBusy(false);
    setMsg('Stripe could not be reached, so nothing changed. Please try again.');
  };

  if (!info?.enabled) {
    return <p className="m-0 max-w-[64ch]">Billing isn't set up yet, so nothing is charged. You can try up to {PREVIEW_BUSINESSES} businesses until then. After that, each one has its own monthly price, from ${LOWEST_BUSINESS_FEE}, and looking around stays free.</p>;
  }
  const rows = Object.entries(info.ownedByBusiness ?? {}).filter(([, n]) => n > 0);
  const total = rows.reduce((a, [k, n]) => a + (BUSINESS_FEES[k] ?? 0) * n, 0);
  return (
    <>
      {rows.length === 0 ? <p className="m-0">You don't pay for any business yet. Buy one from its own page.</p> : (
        <div className="max-w-[560px]">
          <ul className="rule m-0 list-none border-y border-line p-0 tabular">
            {rows.map(([k, n]) => <li key={k} className="flex justify-between gap-4 py-2.5"><span>{getBusiness(k)?.name ?? k}{n > 1 ? `, ${n} copies` : ''}</span><span>${(BUSINESS_FEES[k] ?? 0) * n}</span></li>)}
            <li className="flex justify-between gap-4 py-2.5 font-bold"><span>Businesses, each month</span><span>${total}</span></li>
          </ul>
          <p className="m-0 mt-2 text-sm text-muted">Extra inboxes and any leads you buy are on the same bill. Stripe shows every charge.</p>
        </div>
      )}
      {back === 'done' && <p className="m-0 font-bold" role="status">Thanks. It unlocks as soon as Stripe confirms the payment, usually within a minute.</p>}
      {back === 'cancelled' && <p className="m-0 font-bold" role="status">You left the checkout, so nothing was charged.</p>}
      {info.subscribed && <div><button className="btn" disabled={busy} onClick={() => void manage()}>{busy ? 'Opening Stripe…' : 'Manage billing'}</button><p className="m-0 mt-2 text-sm text-muted">Update your card, see invoices or cancel, on Stripe's own page.</p></div>}
      {msg && <p className="m-0 font-bold" role="alert">{msg}</p>}
    </>
  );
}
