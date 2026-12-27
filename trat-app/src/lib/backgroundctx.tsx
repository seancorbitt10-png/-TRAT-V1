import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useApp } from './store';
import { useAuth } from './authctx';
import { BACKGROUNDS, DEFAULT_BACKGROUND, MAX_PHOTOS, photoIdOf } from './background';
import { clearLocal, dropLocal, dropRemotePhoto, keepLocal, localPhotos, makePhoto, remoteIds, remotePhoto, saveRemotePhoto, topColor, type Kept } from './photos';

interface Ctx {
  photos: Kept[];
  /** The chosen photo is still on its way, or is only on another device. */
  missing: boolean;
  /** Where photos are kept: with the account, or on this device only. */
  place: 'account' | 'device';
  /** Adds a photo and puts it up. Returns words for the person when it can't. */
  add: (f: File) => Promise<string>;
  remove: (id: string) => Promise<string>;
  /** What the app's outermost element needs to draw the chosen background. */
  look: { 'data-bg': string; style?: CSSProperties };
  /** The photo that is on now, if it is one. */
  photo: Kept | undefined;
  /** Signs out and takes everything of this person's off the device. */
  leave: () => Promise<void>;
}
const BgCtx = createContext<Ctx | null>(null);

export function BackgroundProvider({ children }: { children: ReactNode }) {
  const { state, set, reset } = useApp();
  const auth = useAuth();
  const uid = auth.session?.user.id;
  const owner = uid ?? 'device';
  const [photos, setPhotos] = useState<Kept[]>([]);
  const [place, setPlace] = useState<Ctx['place']>('device');
  const [ready, setReady] = useState(false);
  const token = useRef(auth.token);
  token.current = auth.token;
  const now = useRef(owner);
  now.current = owner;

  useEffect(() => {
    let off = false;
    setPhotos([]);
    setPlace('device');
    setReady(false);
    void (async () => {
      const here = await localPhotos(owner);
      if (off) return;
      setPhotos(here);
      const t = uid ? await token.current() : '';
      const ids = t ? await remoteIds(t) : null;
      if (off) return;
      if (!ids) return setReady(true);
      setPlace('account');
      // What was added while only this device could keep it goes to the account now; what was removed elsewhere goes here too.
      const all: Kept[] = [];
      for (const p of here) {
        if (ids.includes(p.id)) all.push({ ...p, saved: true });
        else if (p.saved) void dropLocal(owner, p.id);
        else {
          const saved = await saveRemotePhoto(t, owner, p);
          if (saved) void keepLocal(owner, { ...p, saved });
          all.push({ ...p, saved });
        }
      }
      for (const id of ids) {
        if (all.some((p) => p.id === id)) continue;
        const p = await remotePhoto(t, id);
        if (off) return;
        if (!p) continue;
        all.push({ ...p, saved: true });
        void keepLocal(owner, { ...p, saved: true });
      }
      if (off) return;
      setPhotos(all);
      setReady(true);
    })();
    return () => { off = true; };
  }, [owner, uid]);

  const add = useCallback(async (f: File) => {
    if (photos.length >= MAX_PHOTOS) return `You can keep ${MAX_PHOTOS} photos. Remove one first.`;
    const p = await makePhoto(f);
    if ('error' in p) return p.error;
    if (now.current !== owner) return '';
    const saved = place === 'account' && (await saveRemotePhoto(await token.current(), owner, p));
    const here = await keepLocal(owner, { ...p, saved });
    if (!saved && !here) return "Your browser wouldn't keep the photo, so nothing changed. A private window can cause that.";
    setPhotos((x) => [...x, { ...p, saved }]);
    set({ background: 'photo:' + p.id });
    return place === 'account' && !saved ? "I couldn't reach your account, so this photo is on this device only for now." : '';
  }, [photos.length, place, owner, set]);

  const remove = useCallback(async (id: string) => {
    const p = photos.find((x) => x.id === id);
    if (p?.saved && !(await dropRemotePhoto(await token.current(), id))) return "I couldn't reach your account, so the photo is still there. Try again in a minute.";
    await dropLocal(owner, id);
    setPhotos((x) => x.filter((y) => y.id !== id));
    if (photoIdOf(state.background) === id) set({ background: DEFAULT_BACKGROUND });
    return '';
  }, [photos, owner, state.background, set]);

  const leave = useCallback(async () => {
    await auth.signOut();
    await clearLocal();
    reset();
  }, [auth.signOut, reset]);

  const want = photoIdOf(state.background);
  const photo = want ? photos.find((p) => p.id === want) : undefined;
  const look = useMemo<Ctx['look']>(() => {
    if (!want) return { 'data-bg': state.background };
    if (!photo) return { 'data-bg': DEFAULT_BACKGROUND };
    const s = `rgba(0, 0, 0, ${photo.shade})`;
    return { 'data-bg': 'photo', style: { backgroundImage: `linear-gradient(${s}, ${s}), url("${photo.image}")` } };
  }, [want, photo, state.background]);
  const value = useMemo(() => ({ photos, missing: !!want && !photo && ready, place, add, remove, look, photo, leave }), [photos, want, photo, ready, place, add, remove, look, leave]);
  return <BgCtx.Provider value={value}>{children}</BgCtx.Provider>;
}
/** Colours the phone browser's own bar like the upper edge of the background, where the browser takes a colour for it. */
export function useTopColor() {
  const { look, photo } = useBackground();
  const id = look['data-bg'];
  useEffect(() => {
    const m = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!m) return;
    let off = false;
    const paint = () => {
      if (!photo) { m.content = BACKGROUNDS.find((b) => b.id === id)?.top ?? '#000000'; return; }
      void topColor(photo).then((c) => { if (!off && c) m.content = c; });
    };
    paint();
    window.addEventListener('resize', paint);
    return () => { off = true; window.removeEventListener('resize', paint); m.content = '#000000'; };
  }, [id, photo]);
}
export function useBackground() {
  const c = useContext(BgCtx);
  if (!c) throw new Error('useBackground must be used inside BackgroundProvider');
  return c;
}
