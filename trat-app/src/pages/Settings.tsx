import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../lib/store';
import { useAuth } from '../lib/authctx';
import { useDesk } from '../lib/deskctx';
import { buildExport, downloadJson } from '../lib/exportData';
import { LegalLinks } from './Legal';
import { useBackground } from '../lib/backgroundctx';
import { usePause } from '../lib/usePause';
import { DeleteAccount } from '../components/DeleteAccount';
import { PlanBilling } from '../components/PlanBilling';
import { BackgroundPicker } from '../components/BackgroundPicker';
import { BookingSetup } from '../components/BookingSetup';
import { Label, PageHead, Panel, SwitchRow } from '../components/ui';

export default function Settings() {
  const { state, set } = useApp();
  const { enabled, session } = useAuth();
  const { photos, leave } = useBackground();
  const { desk } = useDesk();
  const { pause, message: pauseMsg } = usePause();
  // The calendar links straight to the open times for calls.
  const { hash } = useLocation();
  useEffect(() => { if (hash === '#calls') document.getElementById('calls')?.scrollIntoView({ block: 'start' }); }, [hash, desk]);
  const exportData = () => downloadJson(`trat-export-${new Date().toISOString().slice(0, 10)}.json`, buildExport(state, session ? { id: session.user.id, email: session.user.email } : null, photos));
  return (
    <>
      <PageHead title="Settings" />
      <Panel title="You">
        <div className="grid max-w-[640px] gap-5 sm:grid-cols-2">
          <Label text="Your name" hint="Your first name greets you on the dashboard."><input className="field w-full" value={state.name} maxLength={40} autoComplete="name" onChange={(e) => set({ name: e.target.value })} /></Label>
          {session && <div><span className="mb-1.5 block text-[16px] font-semibold">Signed in as</span><p className="m-0 truncate py-2.5">{session.user.email}</p></div>}
        </div>
      </Panel>

      <Panel id="look" title="Look"><BackgroundPicker /></Panel>

      <Panel title="Billing"><div className="flex flex-col gap-4"><PlanBilling /></div></Panel>

      <Panel title="Pause">
        <div className="-my-3"><SwitchRow title="Pause everything" on={state.paused} onChange={(v) => void pause(v)}>Stops the AI and every email from your businesses, and cancels anything waiting for your approval, until you switch it back on.</SwitchRow></div>
        {pauseMsg && <p className="m-0 mt-3 font-bold" role="status" aria-live="polite">{pauseMsg}</p>}
      </Panel>

      {session && !!desk?.copies.length && <Panel id="calls" title="Calls"><BookingSetup link={desk.copies.some((c) => c.salesCall) ? 'on' : ''} /></Panel>}

      <Panel title="Your data">
        <div className="flex flex-col gap-6">
          <div><button className="btn" onClick={exportData}>Download my data</button><p className="m-0 mt-2 text-sm text-muted">Everything $TRAT saves for you, as one file (JSON).</p></div>
          <DeleteAccount />
          <div className="border-t border-line pt-5"><LegalLinks /><p className="m-0 mt-2 text-sm text-muted">These are drafts that a lawyer has not reviewed yet.</p></div>
        </div>
      </Panel>
      {enabled && session && <div className="lg:hidden"><button className="btn" onClick={() => void leave()}>Sign out</button></div>}
    </>
  );
}
