import { Moon, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp } from '../lib/store';
import { PLAN_LABEL, PLAN_ORDER, type Skill } from '../types';
import { useAuth } from '../lib/authctx';
import { buildExport, downloadJson } from '../lib/exportData';
import { LegalLinks } from './Legal';
import { Connections } from '../components/Connections';
import { usePause } from '../lib/usePause';
import { DeleteAccount } from '../components/DeleteAccount';

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="glass p-7">
      <h2 className="text-xl">{title}</h2>
      {hint && <p className="mt-1 max-w-[64ch] text-muted">{hint}</p>}
      <div className="mt-5 flex flex-col gap-5">{children}</div>
    </section>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="relative h-7 w-12 shrink-0 rounded-full border border-line transition-colors" style={{ background: on ? 'var(--fg)' : 'var(--fill-strong)' }}>
      <span className="absolute top-0.5 size-5 rounded-full transition-all" style={{ left: on ? 24 : 3, background: on ? 'var(--bg)' : 'var(--fg)' }} />
    </button>
  );
}

export default function Settings() {
  const { state, set, reset } = useApp();
  const { session } = useAuth();
  const { pause, message: pauseMsg } = usePause();
  const exportData = () => downloadJson(`trat-export-${new Date().toISOString().slice(0, 10)}.json`, buildExport(state, session ? { id: session.user.id, email: session.user.email } : null));
  return (
    <div className="flex flex-col gap-4">
      <header className="glass px-7 py-6 sm:px-9">
        <h1 className="text-[clamp(28px,3.6vw,44px)] leading-none">Settings</h1>
      </header>

      <Section title="Appearance">
        <div className="tile flex w-fit p-1" role="group" aria-label="Theme">
          <button className="chip !h-10 !px-5" aria-pressed={state.theme === 'dark'} onClick={() => set({ theme: 'dark' })}><Moon size={16} aria-hidden /> Dark</button>
          <button className="chip !h-10 !px-5" aria-pressed={state.theme === 'light'} onClick={() => set({ theme: 'light' })}><Sun size={16} aria-hidden /> Light</button>
        </div>
      </Section>

      <Section title="Your profile" hint="Your answers decide which businesses show up under Recommended for you.">
        <label className="flex max-w-[360px] flex-col gap-1.5"><span className="font-semibold">Name</span><input className="field" value={state.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="flex max-w-[360px] flex-col gap-1.5">
          <span className="font-semibold">Experience with online business</span>
          <select className="field" value={state.skill} onChange={(e) => set({ skill: e.target.value as Skill })}>
            <option value="novice">New to it</option>
            <option value="intermediate">Some experience</option>
            <option value="advanced">Experienced</option>
          </select>
        </label>
        <label className="flex max-w-[360px] flex-col gap-1.5">
          <span className="font-semibold">Most you can spend to start: ${state.budget}</span>
          <input type="range" min={0} max={500} step={10} value={state.budget} onChange={(e) => set({ budget: +e.target.value })} className="accent-[var(--accent-solid)]" />
        </label>
        <label className="flex max-w-[360px] flex-col gap-1.5">
          <span className="font-semibold">How hands-on do you want to be?</span>
          <select className="field" value={state.autonomy} onChange={(e) => set({ autonomy: e.target.value as typeof state.autonomy })}>
            <option value="hands-on">Hands-on: approve everything</option>
            <option value="balanced">Balanced: approve the important parts</option>
            <option value="hands-off">Hands-off: do as much as possible</option>
          </select>
        </label>
      </Section>

      <Section title="Plan" hint="Prototype only. Billing isn't connected, so this just changes which businesses unlock.">
        <div className="tile flex w-fit flex-wrap p-1" role="group" aria-label="Plan">
          {PLAN_ORDER.map((p) => (
            <button key={p} className="chip !h-10 !px-5" aria-pressed={state.plan === p} onClick={() => set({ plan: p })}>
              <span className="size-2 rounded-full" style={{ background: `var(--plan-${p})` }} /> {PLAN_LABEL[p]}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Safety" hint="More controls, the spend cap and the activity log are under Automation.">
        <div className="flex items-center justify-between gap-6">
          <div><div className="font-bold">Pause everything</div><p className="m-0 max-w-[56ch] text-muted">Stops the agent and cancels every action waiting for your approval, until you turn it back on. Your accounts and money stay yours.</p></div>
          <Switch on={state.paused} onChange={(v) => void pause(v)} label="Pause everything" />
        </div>
        {pauseMsg && <p className="m-0 text-sm" role="status" aria-live="polite">{pauseMsg}</p>}
      </Section>

      <Section title="Connections" hint="Connect a platform so the agent can propose real actions there. Every action waits for your approval, every time.">
        <Connections />
      </Section>

      <Section title="Your data" hint="Download a copy of everything $TRAT saves for you, or delete it. The legal pages are drafts that a lawyer has not reviewed yet.">
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn" onClick={exportData}>Export my data (JSON)</button>
        </div>
        <DeleteAccount />
        <LegalLinks />
      </Section>

      <Section title="Prototype tools">
        <div className="flex items-center justify-between gap-6">
          <div><div className="font-bold">Demo data</div><p className="m-0 max-w-[56ch] text-muted">On: the dashboard shows made-up sample numbers. Off: it shows what a brand-new user sees.</p></div>
          <Switch on={state.demo} onChange={(v) => set({ demo: v })} label="Demo data" />
        </div>
        <div><button className="btn" onClick={() => { if (window.confirm('Reset all prototype data on this device?')) reset(); }}>Reset prototype data</button></div>
      </Section>
    </div>
  );
}
