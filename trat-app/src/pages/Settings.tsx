import { Moon, Sun } from 'lucide-react';
import { useApp } from '../lib/store';
import { useAuth } from '../lib/authctx';
import { useDesk } from '../lib/deskctx';
import { buildExport, downloadJson } from '../lib/exportData';
import { LegalLinks } from './Legal';
import { usePause } from '../lib/usePause';
import { DeleteAccount } from '../components/DeleteAccount';
import { PlanBilling } from '../components/PlanBilling';
import { BookingSetup } from '../components/BookingSetup';
import { Label, PageHead, Panel, SwitchRow } from '../components/ui';

export default function Settings() {
  const { state, set, reset } = useApp();
  const { enabled, session, signOut } = useAuth();
  const { desk } = useDesk();
  const { pause, message: pauseMsg } = usePause();
  const exportData = () => downloadJson(`trat-export-${new Date().toISOString().slice(0, 10)}.json`, buildExport(state, session ? { id: session.user.id, email: session.user.email } : null));
  return (
    <>
      <PageHead title="Settings" />
      <Panel title="You">
        <div className="grid max-w-[640px] gap-5 sm:grid-cols-2">
          <Label text="Your first name" hint="Used to greet you."><input className="field w-full" value={state.name} maxLength={40} autoComplete="given-name" onChange={(e) => set({ name: e.target.value })} /></Label>
          {session && <div><span className="mb-1.5 block text-[15px] font-bold">Signed in as</span><p className="m-0 truncate py-2.5">{session.user.email}</p></div>}
          <div className="sm:col-span-2">
            <span className="mb-1.5 block text-[15px] font-bold" id="theme">Colors</span>
            <div className="seg" role="group" aria-labelledby="theme">
              <button aria-pressed={state.theme === 'dark'} onClick={() => set({ theme: 'dark' })}><Moon size={16} aria-hidden /> Dark</button>
              <button aria-pressed={state.theme === 'light'} onClick={() => set({ theme: 'light' })}><Sun size={16} aria-hidden /> Light</button>
            </div>
          </div>
        </div>
      </Panel>

      <Panel title="Billing"><div className="flex flex-col gap-4"><PlanBilling /></div></Panel>

      <Panel title="Pause">
        <div className="-my-3"><SwitchRow title="Pause everything" on={state.paused} onChange={(v) => void pause(v)}>Stops the AI and every email from your businesses, and cancels anything waiting for your approval, until you switch it back on.</SwitchRow></div>
        {pauseMsg && <p className="m-0 mt-3 font-bold" role="status" aria-live="polite">{pauseMsg}</p>}
      </Panel>

      {session && !!desk?.copies.length && <Panel title="Calls"><BookingSetup link={desk.copies.some((c) => c.salesCall) ? 'on' : ''} /></Panel>}

      <Panel title="Your data">
        <div className="flex flex-col gap-6">
          <div><button className="btn" onClick={exportData}>Download my data</button><p className="m-0 mt-2 text-sm text-muted">Everything $TRAT saves for you, as one file (JSON).</p></div>
          <DeleteAccount />
          <div className="border-t border-line pt-5"><LegalLinks /><p className="m-0 mt-2 text-sm text-muted">These are drafts that a lawyer has not reviewed yet.</p></div>
        </div>
      </Panel>
      {enabled && session && <div className="lg:hidden"><button className="btn" onClick={() => { void signOut().then(reset); }}>Sign out</button></div>}
    </>
  );
}
