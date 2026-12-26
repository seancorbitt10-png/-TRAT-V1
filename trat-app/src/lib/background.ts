// What is behind the panes of the app: one of the built-in backgrounds, or a photo the person added. Pure, erasable
// TypeScript, tested in scripts/test-background.mjs. Keeping and fetching the photos is in lib/photos.ts.

export const BACKGROUNDS = [
  { id: 'lines', name: 'Mountain lines' },
  { id: 'ridges', name: 'Ridges' },
  { id: 'glow', name: 'Purple light' },
  { id: 'black', name: 'Plain black' },
] as const;
export const DEFAULT_BACKGROUND = 'lines';
/** Photos one person can keep. The database holds the same number (supabase/schema.sql). */
export const MAX_PHOTOS = 4;
export const PHOTO_ID = /^[a-z0-9]{8,20}$/;
/** The longest a saved photo may be, as text. The database holds the same number. */
export const PHOTO_CHARS = 420_000;
export const PHOTO_FILE_BYTES = 25_000_000;

/** A background as it is saved: a built-in one, or "photo:" and the photo's id. Anything else becomes the default. */
export function cleanBackground(v: unknown): string {
  if (typeof v !== 'string') return DEFAULT_BACKGROUND;
  if (BACKGROUNDS.some((b) => b.id === v)) return v;
  return v.startsWith('photo:') && PHOTO_ID.test(v.slice(6)) ? v : DEFAULT_BACKGROUND;
}
export const photoIdOf = (background: string) => (background.startsWith('photo:') ? background.slice(6) : '');

/** The brightest grey (0 to 255) a photo may show through its shade, so that white, grey and purple words stay readable. */
export const BRIGHTEST = 78;
/** How see-through the panes are over a photo. Kept in step with --pane in index.css by scripts/test-contrast.mjs. */
export const PANE = 0.84;
const LEAST_SHADE = 0.35;
/** How much black goes over a photo, from the brightest part of it: a bright photo gets more than a dark one. */
export function shadeFor(cells: number[]): number {
  const top = Math.max(0, ...cells.filter((x) => Number.isFinite(x)));
  return Math.min(1, Math.max(LEAST_SHADE, Math.ceil((1 - BRIGHTEST / Math.max(top, 1)) * 100) / 100));
}
/** The brightest channel of each pixel in a small copy of the photo. */
export function cellsOf(rgba: ArrayLike<number>): number[] {
  const out: number[] = [];
  for (let i = 0; i + 3 < rgba.length; i += 4) out.push(Math.max(rgba[i], rgba[i + 1], rgba[i + 2]));
  return out;
}

export interface Photo { id: string; image: string; shade: number }
/** Checks a photo that came back from the database or this device before it is drawn. */
export function cleanPhoto(v: unknown): Photo | null {
  const p = v as Partial<Photo> | null;
  if (!p || typeof p.id !== 'string' || !PHOTO_ID.test(p.id)) return null;
  if (typeof p.image !== 'string' || p.image.length > PHOTO_CHARS || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(p.image)) return null;
  const shade = Number(p.shade);
  return { id: p.id, image: p.image, shade: Number.isFinite(shade) && shade >= LEAST_SHADE && shade <= 1 ? shade : shadeFor([255]) };
}
