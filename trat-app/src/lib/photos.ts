// The photos a person adds as backgrounds. Each is made smaller in the browser, which also drops the place and camera
// details a phone writes into it, and is kept on this device under the person's own id. When the database has the
// user_photos table (supabase/schema.sql), it is saved to their account too, where only they can read it.
import { cellsOf, cleanPhoto, meanColor, PHOTO_CHARS, PHOTO_FILE_BYTES, PHOTO_ID, shadeFor, topStrip, type Photo } from './background';
import { restHead, REST_URL } from './auth';

const DB = 'trat.photos';
const STORE = 'photos';
/** saved: the account has it too. A saved photo that is gone from the account was removed on another device. */
export type Kept = Photo & { saved: boolean };
type Row = Kept & { owner: string; key: string };

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'key' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((res, rej) => {
      const t = db.transaction(STORE, mode);
      const q = fn(t.objectStore(STORE));
      t.oncomplete = () => res(q.result);
      t.onerror = t.onabort = () => rej(t.error);
    });
  } finally {
    db.close();
  }
}
export async function localPhotos(owner: string): Promise<Kept[]> {
  try {
    return (await run<Row[]>('readonly', (s) => s.getAll())).filter((r) => r.owner === owner).flatMap((r) => { const p = cleanPhoto(r); return p ? [{ ...p, saved: r.saved === true }] : []; });
  } catch {
    return [];
  }
}
export const keepLocal = (owner: string, p: Kept) => run('readwrite', (s) => s.put({ ...p, owner, key: `${owner}/${p.id}` } satisfies Row)).then(() => true, () => false);
export const dropLocal = (owner: string, id: string) => run('readwrite', (s) => s.delete(`${owner}/${id}`)).then(() => true, () => false);
/** Signing out or deleting everything takes the photos off this device. */
export const clearLocal = () => run('readwrite', (s) => s.clear()).then(() => true, () => false);

const table = REST_URL + '/user_photos';
const read = async (token: string, query: string): Promise<unknown[] | null> => {
  const r = await fetch(`${table}?${query}`, { headers: restHead(token) }).catch(() => null);
  const j = r && r.ok ? await r.json().catch(() => null) : null;
  return Array.isArray(j) ? j : null;
};
/** Which photos the account has, oldest first, or null when the database has no place for them yet or can't be reached. */
export async function remoteIds(token: string): Promise<string[] | null> {
  const j = await read(token, 'select=id&order=created_at');
  return j ? j.map((x) => String((x as { id?: unknown })?.id ?? '')).filter((id) => PHOTO_ID.test(id)) : null;
}
export async function remotePhoto(token: string, id: string): Promise<Photo | null> {
  return cleanPhoto((await read(token, `select=id,image,shade&id=eq.${encodeURIComponent(id)}`))?.[0]);
}
export async function saveRemotePhoto(token: string, owner: string, p: Photo): Promise<boolean> {
  const r = await fetch(`${table}?on_conflict=user_id,id`, { method: 'POST', headers: { ...restHead(token), prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ user_id: owner, id: p.id, image: p.image, shade: p.shade }) }).catch(() => null);
  return !!r && r.ok;
}
export async function dropRemotePhoto(token: string, id: string): Promise<boolean> {
  const r = await fetch(`${table}?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers: { ...restHead(token), prefer: 'return=minimal' } }).catch(() => null);
  return !!r && r.ok;
}

/** Opens a picture file and draws it at most this large. Works for anything the browser itself can show. */
export async function drawPicture(f: Blob, size: (w: number, h: number) => [number, number]): Promise<HTMLCanvasElement | null> {
  const bmp = await createImageBitmap(f).catch(() => null);
  if (!bmp || !bmp.width || !bmp.height) return null;
  const [w, h] = size(bmp.width, bmp.height);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#fff'; // a see-through picture gets a white ground, as on a page
  g.fillRect(0, 0, w, h);
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return c;
}
/** A JPEG no longer than max characters, trying a little less quality each time. */
export function jpegUnder(c: HTMLCanvasElement, max: number, from = 0.82): string | null {
  for (let q = from; q > 0.2; q -= 0.12) {
    const d = c.toDataURL('image/jpeg', q);
    if (d.startsWith('data:image/jpeg') && d.length <= max) return d;
  }
  return null;
}

/** The colour a photo shows at the upper edge of this screen, or null when it can't be read. */
export async function topColor(p: Photo): Promise<string | null> {
  const img = new Image();
  img.src = p.image;
  try { await img.decode(); } catch { return null; }
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 2;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(img, ...topStrip(img.naturalWidth, img.naturalHeight, innerWidth, innerHeight), 0, 0, 32, 2);
  return meanColor(g.getImageData(0, 0, 32, 2).data, p.shade);
}

export async function makePhoto(f: File): Promise<Photo | { error: string }> {
  if (f.size > PHOTO_FILE_BYTES) return { error: 'That photo is over 25 MB. Pick a smaller one.' };
  let c = await drawPicture(f, (w, h) => { const k = Math.min(1, 1920 / Math.max(w, h)); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; });
  if (!c) return { error: "Your browser can't open that file as a photo. Use a JPG or PNG." };
  let image = jpegUnder(c, PHOTO_CHARS);
  if (!image) {
    const small = await drawPicture(f, (w, h) => { const k = Math.min(1, 1280 / Math.max(w, h)); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; });
    if (small) { c = small; image = jpegUnder(small, PHOTO_CHARS); }
  }
  if (!image) return { error: "That photo couldn't be made small enough. Try another one." };
  const s = document.createElement('canvas');
  s.width = s.height = 32;
  const g = s.getContext('2d', { willReadFrequently: true });
  if (!g) return { error: "Your browser couldn't read that photo. Try again." };
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, 0, 32, 32);
  return { id: crypto.randomUUID().replace(/-/g, '').slice(0, 16), image, shade: shadeFor(cellsOf(g.getImageData(0, 0, 32, 32).data)) };
}
