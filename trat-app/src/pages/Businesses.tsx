import { useSearchParams } from 'react-router-dom';
import { useApp } from '../lib/store';
import { BUSINESSES } from '../lib/businesses';
import { BizCert } from '../components/BizCert';
import { Notice, PageHead } from '../components/ui';
import catalog from '../data/catalog.json';

/** Everything on offer: the businesses that are open, then the ones still being built. */
export default function Businesses() {
  const { state } = useApp();
  const [params] = useSearchParams();
  const count = (id: string) => Object.values(state.started).filter((i) => i.bizId === id).length;
  return (
    <>
      <PageHead title="Businesses">
        Each one is a service that an AI runs for one kind of local company. You own it, set the price and keep the clients. Looking is free, and you can run as many as you like, including the same one in several areas.
      </PageHead>
      {params.get('billing') === 'cancelled' && <Notice>You left the checkout, so nothing was charged.</Notice>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {BUSINESSES.map((b) => <BizCert key={b.id} b={b} running={count(b.id)} />)}
      </div>
      <p className="m-0 max-w-[70ch] text-muted"><strong className="text-fg">No income promises.</strong> A business still needs clients who decide to pay, and most new businesses earn little or nothing at first.</p>

      <section aria-labelledby="soon" className="mt-6">
        <h2 id="soon" className="text-[24px]">Coming soon</h2>
        <p className="m-0 mt-1 text-muted">{catalog.openRule}</p>
        <ul className="rule m-0 mt-4 list-none border-y border-line p-0">
          {catalog.comingSoon.map((c) => (
            <li key={c.id} className="grid gap-x-8 gap-y-1 py-4 md:grid-cols-[minmax(240px,1fr)_2fr]">
              <div><h3>{c.name}</h3><p className="m-0 text-sm text-muted">{c.industry}</p></div>
              <p className="m-0 text-muted">{c.tagline}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
