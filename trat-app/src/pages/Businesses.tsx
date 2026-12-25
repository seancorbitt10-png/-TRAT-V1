import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../lib/store';
import { useDesk } from '../lib/deskctx';
import { useCopies } from '../lib/copies';
import { copyStatus } from '../lib/copyStatus';
import { BUSINESSES, getBusiness } from '../lib/businesses';
import { BizCert } from '../components/BizCert';
import { iconFor } from '../components/icons';
import { useTodos } from '../components/Inbox';
import { Loading, Notice, PageHead, Panel } from '../components/ui';
import catalog from '../data/catalog.json';

/** What waits for the person across every business, most pressing first. The same list is under the bell. */
function NeedsYou() {
  const { desk, state: at } = useDesk();
  const list = useTodos();
  return (
    <Panel title="Needs you" className="h-full">
      {list.length === 0 && !desk ? (at !== 'loading' ? <p className="m-0 text-muted">I couldn't check this just now.</p> : <Loading label="Checking what needs you" />) : list.length === 0 ? (
        <p className="m-0 text-muted">Nothing right now. The AI carries on, and anything that needs you shows up here.</p>
      ) : (
        <ul className="rule m-0 list-none p-0">
          {list.slice(0, 6).map((t, i) => (
            <li key={t.id} className="flex items-center gap-4 py-3.5 first:pt-0 last:pb-0">
              <span className="min-w-0 flex-1"><span className="block font-semibold">{t.title}</span>{t.about && <span className="block text-[15.5px] text-muted">{t.about}</span>}</span>
              <Link to={t.to} className={`btn shrink-0 ${i === 0 ? 'btn-primary' : ''}`}>{t.action}</Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Yours() {
  const { state } = useApp();
  const { desk } = useDesk();
  const copies = useCopies();
  return (
    <Panel title="Your businesses" className="h-full">
      <ul className="rule m-0 list-none p-0">
        {copies.map(([id, i]) => {
          const Icon = iconFor(getBusiness(i.bizId)?.icon ?? '');
          const s = copyStatus(desk?.copies.find((x) => x.instanceId === id), desk, state.paused);
          const live = desk?.clients.filter((x) => x.instanceId === id && x.status === 'live').length ?? 0;
          const talking = desk?.queue.filter((q) => q.instance_id === id && q.status === 'queued' && q.step > 0).length ?? 0;
          return (
            <li key={id} className="py-3.5 first:pt-0 last:pb-0">
              <Link to={`/run/${id}`} className="group flex flex-wrap items-center gap-x-4 gap-y-1.5 no-underline">
                <Icon size={27} strokeWidth={1.9} aria-hidden className="flex-none" />
                <span className="min-w-0 flex-1 basis-52"><span className="block font-semibold group-hover:underline">{i.name}</span><span className="block text-[15.5px] text-muted tabular">{live} {live === 1 ? 'client' : 'clients'}, {talking} {talking === 1 ? 'company' : 'companies'} being followed up</span></span>
                <span className={`tag ${s.tone}`}>{s.text}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** The businesses this person runs, everything on offer, and the ones still being built. */
export default function Businesses() {
  const { state } = useApp();
  const [params] = useSearchParams();
  const owns = useCopies().length > 0;
  const count = (id: string) => Object.values(state.started).filter((i) => i.bizId === id).length;
  return (
    <>
      <PageHead title="Businesses">Each one is a service that an AI runs for one kind of local company. You own it, set the price and keep the clients.</PageHead>
      {params.get('billing') === 'cancelled' && <Notice>You left the checkout, so nothing was charged.</Notice>}
      {owns && <div className="grid items-stretch gap-3 lg:gap-[25px] xl:grid-cols-2"><Yours /><NeedsYou /></div>}

      <Panel title={owns ? 'Start another' : 'Open now'} hint="Looking is free. You can run as many as you like, including the same one in several areas.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {BUSINESSES.map((b) => <BizCert key={b.id} b={b} running={count(b.id)} />)}
        </div>
        <p className="m-0 mt-5 max-w-[80ch] text-muted"><strong className="text-fg">No income promises.</strong> A business still needs clients who decide to pay, and most new businesses earn little or nothing at first.</p>
      </Panel>

      <Panel title="Coming soon" hint={catalog.openRule}>
        <ul className="rule m-0 list-none p-0">
          {catalog.comingSoon.map((c) => (
            <li key={c.id} className="grid gap-x-8 gap-y-1 py-4 last:pb-0 md:grid-cols-[minmax(240px,1fr)_2fr]">
              <div><h3>{c.name}</h3><p className="m-0 text-[15.5px] text-muted">{c.industry}</p></div>
              <p className="m-0 text-muted">{c.tagline}</p>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
