import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Check, ImagePlus, Trash2 } from 'lucide-react';
import { useApp } from '../lib/store';
import { useBackground } from '../lib/backgroundctx';
import { BACKGROUNDS, MAX_PHOTOS } from '../lib/background';
import { SwitchRow } from './ui';

function Choice({ name, on, onPick, bg, style, children }: { name: string; on: boolean; onPick: () => void; bg: string; style?: CSSProperties; children?: ReactNode }) {
  return (
    <div className="relative min-w-0">
      <button type="button" aria-pressed={on} onClick={onPick} className={`card block w-full cursor-pointer overflow-hidden p-0 text-left ${on ? 'is-on' : ''}`}>
        <span className="map preview relative block aspect-[16/9] overflow-hidden rounded-t-[17px]" data-bg={bg} style={style} aria-hidden>
          <span className="absolute inset-x-[16%] bottom-[24%] top-[24%] rounded-[8px] border border-[var(--edge)] bg-[#040404]" />
        </span>
        <span className="flex min-h-[46px] items-center justify-between gap-1.5 px-3 text-[15.5px] font-semibold leading-tight sm:px-3.5 sm:text-[16px]"><span>{name}</span>{on && <Check size={18} strokeWidth={3} aria-hidden className="flex-none text-purple-text" />}</span>
      </button>
      {children}
    </div>
  );
}

/** Settings, Look: the background behind the panes, the person's own photos, and whether the business cards move. */
export function BackgroundPicker() {
  const { state, set } = useApp();
  const { photos, missing, place, add, remove } = useBackground();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const upload = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    setNote('');
    setNote(await add(f).catch(() => 'That did not work, so nothing changed. Try again.'));
    setBusy(false);
  };
  return (
    <>
      <h3 id="bg-title">Background</h3>
      <p className="m-0 mb-4 mt-1 max-w-[62ch] text-muted">What you see around the panels, on every page once you're signed in.</p>
      <div role="group" aria-labelledby="bg-title" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
        {BACKGROUNDS.map((b) => <Choice key={b.id} name={b.name} bg={b.id} on={state.background === b.id || (missing && b.id === 'lines')} onPick={() => set({ background: b.id })} />)}
        {photos.map((p, i) => (
          <Choice key={p.id} name={`Your photo${photos.length > 1 ? ` ${i + 1}` : ''}`} bg="photo" style={{ backgroundImage: `url("${p.image}")` }} on={state.background === 'photo:' + p.id} onPick={() => set({ background: 'photo:' + p.id })}>
            <button type="button" className="pill absolute right-2 top-2 grid size-[40px] place-items-center !bg-black" aria-label={`Remove your photo${photos.length > 1 ? ` ${i + 1}` : ''}`} onClick={() => void remove(p.id).then(setNote)}><Trash2 size={17} aria-hidden /></button>
          </Choice>
        ))}
        {photos.length < MAX_PHOTOS && (
          <button type="button" disabled={busy} onClick={() => file.current?.click()} className="card flex min-h-[120px] cursor-pointer flex-col items-center justify-center gap-2 !border-dashed p-3 text-center text-[16px] font-semibold disabled:cursor-wait">
            <ImagePlus size={26} aria-hidden /> {busy ? 'Adding your photo...' : 'Add your own photo'}
          </button>
        )}
      </div>
      <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Photo for your background" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
      {(note || missing) && <p className="m-0 mt-3 font-semibold" role="status">{note || 'The photo you chose is only on your other device, so this one shows the mountain lines.'}</p>}
      <p className="m-0 mt-3 max-w-[68ch] text-sm text-muted">Only you can see your photos. They are darkened a little so the words stay easy to read. {place === 'account' ? 'They are saved to your account, so they show on your other devices too.' : 'They stay on this device, and signing out removes them.'}</p>
      <div className="-mb-3 mt-4 border-t border-line"><SwitchRow title="Move the business cards" on={state.slide} onChange={(v) => set({ slide: v })}>The cards under the chart glide past when there are more than fit. They stop while you point at one.</SwitchRow></div>
    </>
  );
}
