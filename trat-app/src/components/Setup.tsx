import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, Sparkles } from 'lucide-react';
import { useAuth } from '../lib/authctx';
import { useApp } from '../lib/store';
import { useDesk } from '../lib/deskctx';
import { approveCampaign, deskError, draftCampaign, saveCopy, setInboxes, switchCopy, type CopyView } from '../lib/deskApi';
import { getBilling } from '../lib/agent';
import { COMMON_PRICES, MAX_INBOXES, NEW_PER_INBOX_PER_DAY, US_STATES, WARMUP_DAYS, type Campaign } from '../lib/campaign';
import { EXTRA_INBOX_FEE, PLANNED_CUT } from '../lib/pricing';
import { FOLLOW_DAYS, STEP_LABEL } from '../lib/outreach';
import { DESK_PROFILES } from '../lib/desk';
import { BookingSetup } from './BookingSetup';
import { day, Label, Loading, Notice, SwitchRow, titled } from './ui';

/** One step of the setup: closed once it is done, with its answer in the title row. */
function Step({ n, title, done, answer, open, onToggle, children }: { n: number; title: string; done: boolean; answer: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <li className="py-1">
      <button type="button" className="flex min-h-[58px] w-full cursor-pointer items-center gap-4 border-0 bg-transparent p-0 py-2 text-left text-fg" aria-expanded={open} onClick={onToggle}>
        <span className="grid size-8 shrink-0 place-items-center rounded-full border text-[15px] font-bold tabular" style={done ? { background: 'var(--fg)', color: 'var(--bg)', borderColor: 'var(--fg)' } : { borderColor: 'var(--line-strong)' }}>
          {done ? <Check size={17} strokeWidth={3} aria-hidden /> : n}
        </span>
        <span className="min-w-0 flex-1"><span className="block text-[17px] font-bold">{title}<span className="sr-only">{done ? ', done' : ', not done yet'}</span></span>{!open && answer && <span className="block truncate text-muted">{answer}</span>}</span>
        <ChevronDown size={20} className={`shrink-0 text-muted ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && <div className="pb-6 pt-1 sm:pl-12">{children}</div>}
    </li>
  );
}

function Emails({ copy, save }: { copy: CopyView; save: Save }) {
  const auth = useAuth();
  const [c, setC] = useState<Campaign>(copy.campaign ?? copy.suggested);
  const [wish, setWish] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const changed = !copy.campaign || JSON.stringify(copy.campaign) !== JSON.stringify(c);
  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 max-w-[66ch] text-muted">This is the first email and its two follow-ups. The company's name and city are filled in where it says {'{company}'} and {'{city}'}. Your name, mailing address and an unsubscribe link are added under every email. Change anything, then approve it once.</p>
      <Label text="Subject"><input className="field w-full" value={c.subject} maxLength={120} onChange={(e) => setC({ ...c, subject: e.target.value })} /></Label>
      {c.emails.map((body, i) => (
        <Label key={i} text={`${STEP_LABEL[i]}${i ? `, ${FOLLOW_DAYS[i]} days later` : ''}`}>
          <textarea className="field w-full" rows={i === 0 ? 9 : 6} value={body} maxLength={3000} onChange={(e) => setC({ ...c, emails: c.emails.map((x, j) => (j === i ? e.target.value : x)) })} />
        </Label>
      ))}
      <div className="tile p-4">
        <Label text="Or have the AI write new ones" hint="Say what you want different, like a warmer tone or a shorter first email. It uses one AI message.">
          <span className="flex flex-wrap gap-2">
            <input className="field min-w-0 flex-1 basis-56" value={wish} maxLength={300} placeholder="Shorter, and mention storm season" onChange={(e) => setWish(e.target.value)} />
            <button type="button" className="btn" disabled={!!busy} onClick={async () => {
              setBusy('draft');
              setMsg('');
              const r = await draftCampaign(await auth.token(), copy.instanceId, wish);
              setBusy('');
              if (r.ok) { setC(r.j.campaign as Campaign); setMsg('Written. Read it before you approve it.'); } else setMsg(deskError(r.error));
            }}><Sparkles size={17} aria-hidden /> {busy === 'draft' ? 'Writing…' : 'Write them'}</button>
          </span>
        </Label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" disabled={!!busy || !changed} onClick={async () => {
          setBusy('ok');
          const e = await save(async (t) => approveCampaign(t, copy.instanceId, c));
          setBusy('');
          setMsg(e || 'Approved.');
        }}>{busy === 'ok' ? 'Saving…' : changed ? 'Approve these emails' : 'Approved'}</button>
        {copy.campaign && !changed && <span className="text-muted">Approved {day(copy.campaignAt)}</span>}
        {msg && <span role="status">{msg}</span>}
      </div>
    </div>
  );
}

type Save = (fn: (token: string) => Promise<{ ok: true; j: Record<string, any> } | { ok: false; error: string; j?: Record<string, any> }>) => Promise<string>;

/** Everything one business needs before it can look for clients, as a short list of steps, and the switches after it. */
export function Setup({ instanceId, bizId, name }: { instanceId: string; bizId: string; name: string }) {
  const auth = useAuth();
  const { state: app, patchWork } = useApp();
  const { desk, reload, state: at, error } = useDesk();
  const copy = desk?.copies.find((c) => c.instanceId === instanceId);
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ state: '', places: '', price: '', name: '', company: '', address: '' });
  const [boxesForSale, setBoxesForSale] = useState(false);
  const [askBoxes, setAskBoxes] = useState(0);
  const [askLeads, setAskLeads] = useState(false);
  const who = DESK_PROFILES[bizId]?.client ?? 'company';
  // Fully AI is what a copy starts with, but the choice is only made once the person has seen both ways.
  const picked = app.work[instanceId]?.answers?.[CHOICE];
  const chosen = !!copy && (copy.salesCall || !!copy.campaign || !!picked);

  // The first save makes the server's record of this copy, so a copy started offline catches up here.
  const making = !!desk && !copy && !desk.databaseOld;
  useEffect(() => {
    if (!making) return;
    void auth.token().then((t) => saveCopy(t, { instanceId, bizId })).then(() => reload());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [making]);
  useEffect(() => {
    if (!copy) return;
    setF({ state: copy.state, places: titled(copy.places), price: copy.price ? String(copy.price) : String(COMMON_PRICES[bizId] ?? 249), name: copy.sender.name, company: copy.sender.company, address: copy.sender.address });
    setOpen((o) => o ?? ORDER.find((s) => copy.missing.some((m) => stepOf(m.key) === s) || (s === 'close' && !chosen)) ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [copy?.instanceId, copy?.state, copy?.places, copy?.price, copy?.sender.name, copy?.sender.company, copy?.sender.address]);
  useEffect(() => {
    if (!auth.session) return;
    void auth.token().then(getBilling).then((r) => setBoxesForSale(!('error' in r) && !!r.inboxesForSale && !!r.subscribed));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.session?.user.id]);

  if (at === 'signed_out') return <Notice>Setup is saved to your account, and sign-in isn't set up on this site yet.</Notice>;
  if (at === 'error') return <Notice tone="bad" title="Your setup didn't load">{error} <button className="link font-bold" onClick={() => void reload()}>Try again</button></Notice>;
  if (desk?.databaseOld) return <Notice tone="warn" title="Setup opens after an update">The site owner still has to update the database. You can talk to your agent in the meantime.</Notice>;
  if (!desk || !copy) return <Loading label="Loading your setup" rows={5} />;

  const save: Save = async (fn) => {
    setBusy(true);
    setMsg('');
    const r = await fn(await auth.token());
    if (r.ok) await reload();
    setBusy(false);
    return r.ok ? '' : r.error === 'campaign' && r.j?.detail ? String(r.j.detail) : deskError(r.error);
  };
  const missing = new Set(copy.missing.map((m) => m.key));
  const next = (key: string) => {
    const left = ORDER.filter((s) => s !== key && (copy.missing.some((m) => stepOf(m.key) === s) || (s === 'close' && !chosen)));
    setOpen(left[0] ?? null);
  };
  const submit = (key: string, body: Parameters<typeof saveCopy>[1]) => async (e?: React.FormEvent) => {
    e?.preventDefault();
    const err = await save((t) => saveCopy(t, body));
    if (err) setMsg(err); else next(key);
  };
  const pickMode = async (salesCall: boolean) => {
    if (salesCall !== copy.salesCall) {
      const e = await save((t) => saveCopy(t, { instanceId, bizId, salesCall }));
      if (e) return setMsg(e);
    }
    patchWork(instanceId, (w) => ({ ...w, answers: { ...w.answers, [CHOICE]: salesCall ? 'With a 15-minute call' : 'Fully by AI' } }));
    if (!salesCall) next('close');
  };
  const flip = async (patch: Partial<{ autopilot: boolean; autoReply: boolean; buyLeads: boolean; agree: boolean; leadsMax: number }>) => setMsg(await save((t) => switchCopy(t, { instanceId, ...patch })));
  const toggle = (k: string) => { setMsg(''); setOpen(open === k ? null : k); };
  const price = Number(f.price) || 0;
  const keep = Math.max(0, price * (1 - PLANNED_CUT));
  const done = { area: !missing.has('area'), close: chosen && !missing.has('booking'), price: !missing.has('price'), sender: !missing.has('sender'), emails: !missing.has('campaign') };
  const left = Object.values(done).filter((x) => !x).length;
  const row = <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>;
  const ready = copy.boxes.filter((b) => b.status === 'ready').length;
  const firstReady = copy.boxes.filter((b) => b.status === 'warming').sort((a, b) => a.readyAt.localeCompare(b.readyAt))[0];

  return (
    <div className="flex flex-col gap-5">
      {copy.held && <Notice tone="warn" title="On hold for a legal review">{DESK_PROFILES[bizId]?.needsLawyer ?? 'This business can be set up, but it stays off until a lawyer has reviewed it.'}</Notice>}
      <section className="panel p-5 sm:p-6" aria-labelledby="setup">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="setup">{left ? 'Set it up' : 'Setup is done'}</h2>
          <p className="m-0 text-muted tabular" role="status">{left ? `${5 - left} of 5 done` : 'Open any step to change it'}</p>
        </div>
        <ol className="rule m-0 mt-3 list-none p-0">
          <Step n={1} title="Where it looks for clients" done={done.area} answer={copy.state ? `${US_STATES[copy.state]}${copy.places ? `: ${titled(copy.places)}` : ', the whole state'}` : ''} open={open === 'area'} onToggle={() => toggle('area')}>
            <form className="grid max-w-[620px] gap-4 sm:grid-cols-2" onSubmit={submit('area', { instanceId, bizId, state: f.state, places: f.places })}>
              <Label text="State"><select className="field w-full" required value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })}><option value="">Pick one</option>{Object.entries(US_STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Label>
              <Label text="Cities or ZIP codes (optional)" hint="Separate them with commas. Leave it empty for the whole state."><input className="field w-full" value={f.places} maxLength={400} placeholder="Woodstock, Marietta, 30188" onChange={(e) => setF({ ...f, places: e.target.value })} /></Label>
              <div className="sm:col-span-2">{row}</div>
            </form>
          </Step>

          <Step n={2} title="How new clients sign up" done={done.close} answer={!chosen ? 'With a short call from you, or fully by AI' : copy.salesCall ? 'With a 15-minute call from you' : 'Fully by AI'} open={open === 'close'} onToggle={() => toggle('close')}>
            <div className="grid gap-3 md:grid-cols-2" role="radiogroup" aria-label="How new clients sign up">
              {([
                [true, 'With a short call from you', `The AI finds and warms up the ${who}, and they book 15 minutes with you. You answer their questions, then send the sign-up link.`, 'Owners are asked to trust a stranger with their customers. Talking to a person for 15 minutes makes that much easier.'],
                [false, 'Fully by AI', `The AI answers every question by email and sends the sign-up page. You never talk to anyone.`, 'It takes none of your time, and fewer owners will say yes.'],
              ] as const).map(([v, title, text, why]) => (
                <button key={title} type="button" role="radio" aria-checked={chosen && copy.salesCall === v} disabled={busy} onClick={() => void pickMode(v)} className="flex cursor-pointer flex-col items-start rounded-lg border-2 bg-transparent p-4 text-left text-fg" style={{ borderColor: chosen && copy.salesCall === v ? 'var(--fg)' : 'var(--line)' }}>
                  <span className="flex w-full items-center justify-between gap-2"><span className="text-[17px] font-bold">{title}</span>{v ? <span className="tag tag-you">Recommended</span> : null}</span>
                  <span className="mt-2 text-muted">{text}</span>
                  <span className="mt-2">{why}</span>
                  <span className="mt-3 flex items-center gap-2 text-sm font-bold">{chosen && copy.salesCall === v ? <><Check size={16} strokeWidth={3} aria-hidden /> Chosen</> : 'Choose this'}</span>
                </button>
              ))}
            </div>
            {copy.campaign === null && done.sender && copy.missing.some((m) => m.key === 'campaign') && <p className="m-0 mt-3 text-sm text-muted">Changing this changes what the emails ask for, so you approve them again.</p>}
            {copy.salesCall && (
              <div className="mt-5">
                <BookingSetup link={copy.sender.booking} onLink={async (url) => { const e = await save((t) => saveCopy(t, { instanceId, bizId, sender: { booking: url } })); if (e) setMsg(e); else next('close'); }} />
              </div>
            )}
          </Step>

          <Step n={3} title="What clients pay you" done={done.price} answer={copy.price ? `$${copy.price} a month` : ''} open={open === 'price'} onToggle={() => toggle('price')}>
            <form className="flex max-w-[620px] flex-col gap-4" onSubmit={submit('price', { instanceId, bizId, price })}>
              <Label text="Monthly price for each client" hint={`$${COMMON_PRICES[bizId] ?? 249} is a sensible place to start. You can change it later for new clients.`}>
                <span className="flex max-w-[220px] items-center gap-2"><span className="num text-2xl">$</span><input className="field w-full tabular" inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value.replace(/[^\d.]/g, '') })} /></span>
              </Label>
              {price >= 20 && <p className="m-0 tabular text-muted">From each ${price} payment, ${(price * PLANNED_CUT).toFixed(2)} goes to $TRAT and ${keep.toFixed(2)} stays with you, before Stripe's card fee.</p>}
              <div>{row}</div>
            </form>
          </Step>

          <Step n={4} title="Who the emails come from" done={done.sender} answer={[copy.sender.name, copy.sender.company].filter(Boolean).join(', ')} open={open === 'sender'} onToggle={() => toggle('sender')}>
            <form className="grid max-w-[620px] gap-4 sm:grid-cols-2" onSubmit={submit('sender', { instanceId, bizId, sender: { name: f.name, company: f.company, address: f.address } })}>
              <Label text="Your name"><input className="field w-full" required value={f.name} maxLength={80} autoComplete="name" onChange={(e) => setF({ ...f, name: e.target.value })} /></Label>
              <Label text="Your business name"><input className="field w-full" required value={f.company} maxLength={120} autoComplete="organization" onChange={(e) => setF({ ...f, company: e.target.value })} /></Label>
              <Label className="sm:col-span-2" text="Mailing address" hint="US email law requires a real one under every business email. A PO box or a rented mailbox works, so it doesn't have to be your home."><input className="field w-full" required value={f.address} maxLength={300} autoComplete="street-address" onChange={(e) => setF({ ...f, address: e.target.value })} /></Label>
              <div className="sm:col-span-2">{row}</div>
            </form>
          </Step>

          <Step n={5} title="The emails" done={done.emails} answer={copy.campaign ? copy.campaign.subject : 'Written for you. Read and approve them.'} open={open === 'emails'} onToggle={() => toggle('emails')}>
            {done.sender && done.close ? <Emails key={copy.campaignAt ?? String(copy.salesCall)} copy={copy} save={save} /> : <p className="m-0 text-muted">Finish steps 2 and 4 first, because the emails include your name and your link.</p>}
          </Step>
        </ol>
        {msg && <p className="m-0 mt-2 font-bold" role="alert">{msg}</p>}
      </section>

      <section className="panel p-5 sm:p-6" aria-labelledby="running">
        <h2 id="running">Running it</h2>
        {!desk.cold.on && <div className="mt-3"><Notice title="Email to new companies isn't switched on yet">{desk.cold.reason === 'off' || desk.cold.reason === 'no_provider' ? 'The site owner turns it on once the sending inboxes are ready. Finish your setup now and it starts from there.' : 'The site owner still has to finish setting it up.'}</Notice></div>}
        {desk.cold.on && !desk.cold.may && <div className="mt-3"><Notice>Sending starts once this business is paid for.</Notice></div>}
        <div className="rule mt-2">
          <SwitchRow title="Find and email new companies" on={copy.autopilot} disabled={busy || (left > 0 && !copy.autopilot) || copy.held} onChange={(v) => void flip({ autopilot: v })}>
            {left > 0 ? 'Turns on once the setup is done.' : `The AI picks ${who} businesses in your area and sends each one the emails you approved, up to ${NEW_PER_INBOX_PER_DAY} new companies a day for each inbox.`}
          </SwitchRow>
          <SwitchRow title="Let the AI answer replies by itself" on={copy.autoReply} disabled={busy} onChange={(v) => void flip({ autoReply: v })}>
            {copy.autoReply ? 'It answers questions using only your own details, and stops after three answers so you can step in.' : 'Off: the AI writes an answer, and you press Send.'}
          </SwitchRow>
          <div className="py-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1 basis-72">
                <div className="font-bold">Sending inboxes</div>
                <p className="m-0 max-w-[58ch] text-muted">
                  {copy.boxes.length === 0 ? 'One is included. It is assigned once sending is switched on and an inbox is free.' : ready ? `${ready} of ${copy.boxes.length} ready to send.` : firstReady ? `Warming up, ready around ${day(firstReady.readyAt)}. A new inbox needs about ${WARMUP_DAYS} days before it can send.` : 'Not sending right now. The site owner is looking at it.'}
                  {' '}Extra ones cost ${EXTRA_INBOX_FEE.toFixed(2)} a month each, which is what they cost $TRAT.
                </p>
              </div>
              <label className="flex items-center gap-2"><span className="sr-only">How many inboxes</span>
                <select className="field" value={askBoxes || copy.inboxes} disabled={busy || !boxesForSale} onChange={async (e) => { const n = Number(e.target.value); if (n > copy.inboxes) return setAskBoxes(n); setAskBoxes(0); setMsg(await save((t) => setInboxes(t, { instanceId, inboxes: n }))); }}>
                  {Array.from({ length: MAX_INBOXES }, (_, i) => <option key={i} value={i + 1}>{i + 1} {i ? 'inboxes' : 'inbox'}</option>)}
                </select>
              </label>
            </div>
            {!boxesForSale && <p className="m-0 mt-1 text-sm text-muted">Extra inboxes go on sale once you pay for a business.</p>}
            {askBoxes > copy.inboxes && (
              <div className="tile mt-3 flex flex-wrap items-center gap-3 p-4" role="group" aria-label="Confirm the price">
                <p className="m-0 min-w-0 flex-1 basis-64">This adds ${((askBoxes - copy.inboxes) * EXTRA_INBOX_FEE).toFixed(2)} a month to your $TRAT bill, starting now.</p>
                <button className="btn btn-primary" disabled={busy} onClick={async () => { const e = await save((t) => setInboxes(t, { instanceId, inboxes: askBoxes, agree: true })); setAskBoxes(0); setMsg(e); }}>Yes, add {askBoxes - copy.inboxes === 1 ? 'it' : 'them'}</button>
                <button className="btn" onClick={() => setAskBoxes(0)}>Not now</button>
              </div>
            )}
          </div>
          <div>
            <SwitchRow title="Buy enquiries from $TRAT's ads" on={copy.buyLeads} disabled={busy || (!desk.paidLeads && !copy.buyLeads)} onChange={(v) => { if (v) setAskLeads(true); else void flip({ buyLeads: false }); }}>
              {desk.paidLeads ? `When a ${who} in your state asks for this service on one of our ads, you can take the enquiry for $${desk.paidLeads.price}, which is what the ad costs us. Not every enquiry becomes a client.` : 'Not running yet. $TRAT has no ads out.'}
            </SwitchRow>
            {askLeads && desk.paidLeads && !copy.buyLeads && (
              <div className="tile mb-4 flex flex-wrap items-center gap-3 p-4" role="group" aria-label="Confirm the price">
                <p className="m-0 min-w-0 flex-1 basis-64">You agree to pay ${desk.paidLeads.price} for each enquiry, up to {copy.leadsMax} a month, on your $TRAT bill. That is at most ${desk.paidLeads.price * copy.leadsMax} a month.</p>
                <button className="btn btn-primary" disabled={busy} onClick={() => { setAskLeads(false); void flip({ buyLeads: true, agree: true }); }}>Yes, buy them</button>
                <button className="btn" onClick={() => setAskLeads(false)}>Not now</button>
              </div>
            )}
            {(askLeads || copy.buyLeads) && desk.paidLeads && (
              <Label text="Most enquiries a month" className="mb-4 max-w-[220px]"><select className="field w-full" value={copy.leadsMax} disabled={busy} onChange={(e) => void flip({ leadsMax: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 10, 20].concat([1, 2, 3, 4, 5, 10, 20].includes(copy.leadsMax) ? [] : [copy.leadsMax]).map((n) => <option key={n} value={n}>{n}</option>)}</select></Label>
            )}
          </div>
        </div>
        <p className="m-0 mt-2 text-muted">See who {name} is writing to on <Link className="link" to={`/prospects?copy=${instanceId}`}>Prospects</Link>, and give clients their page on <Link className="link" to={`/clients?copy=${instanceId}`}>Clients</Link>.</p>
      </section>
    </div>
  );
}
const CHOICE = 'How clients sign up';
const ORDER = ['area', 'close', 'price', 'sender', 'emails'];
const stepOf = (key: string) => (key === 'booking' ? 'close' : key === 'campaign' ? 'emails' : key);
