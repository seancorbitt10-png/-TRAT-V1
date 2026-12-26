// A file the person hands to the agent with a message. The browser reads it: words come out of text files, PDFs and Word
// files, and a picture is made smaller. Only that goes along, with that one message, and only the file's name is kept in
// the chat. Pure, erasable TypeScript, tested in scripts/test-attach.mjs. Drawing pictures and opening PDFs needs the
// browser and is in lib/attachBrowser.ts.

/** Shared with the server, which cuts at the same length. */
export const FILE_TEXT = 6000;
export const FILE_NAME = 120;
export const FILE_BYTES = 2_000_000;
/** PDFs, Word files and pictures are bigger than their words, and stay on the person's own device while they are read. */
export const DOC_BYTES = 15_000_000;
export const FILE_TYPES = ['txt', 'csv', 'tsv', 'md', 'json', 'html', 'htm', 'xml', 'log', 'rtf', 'ics', 'vcf', 'eml'];
export const PICTURE_TYPES = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'avif', 'bmp'];
export const ACCEPT = [...FILE_TYPES, 'pdf', 'docx', ...PICTURE_TYPES].map((x) => '.' + x).join(',') + ',text/*,image/*';
/** cut: not all of the file goes along. image: a picture instead of words, as a JPEG in text form. */
export interface AgentFile { name: string; text: string; cut: boolean; image?: string; note?: string }
export type Read = AgentFile | { error: string };

/**
 * What a picture may cost. The AI is billed by squares of 32 by 32 pixels, times 1.2. At 1,200 squares that is 1,440
 * tokens, no more than the 6,000 characters of text a file may bring (about 1,500). The server measures it again.
 */
export const PICTURE_SQUARES = 1200;
export const PICTURE_CHARS = 900_000;
export const squares = (w: number, h: number) => Math.ceil(w / 32) * Math.ceil(h / 32);
/** The largest size of the same shape that stays inside the limit. Never larger than the picture itself. */
export function pictureSize(w: number, h: number): [number, number] {
  let k = Math.min(1, 1568 / Math.max(w, h));
  const at = (x: number) => Math.max(1, Math.round(x * k));
  while (squares(at(w), at(h)) > PICTURE_SQUARES) k *= 0.985;
  return [at(w), at(h)];
}
/** Width and height of a JPEG from its own bytes, or null when it isn't one. */
export function jpegSize(b: Uint8Array): [number, number] | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 8 < b.length; ) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]];
    if (m === 0xda || m === 0xd9) return null;
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
}
/** True for a picture that is what it says and costs no more than it may. */
export function pictureOk(image: unknown): image is string {
  if (typeof image !== 'string' || image.length > PICTURE_CHARS || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(image)) return false;
  try {
    const s = jpegSize(Uint8Array.from(atob(image.slice(23)), (c) => c.charCodeAt(0)));
    return !!s && s[0] > 0 && s[1] > 0 && squares(s[0], s[1]) <= PICTURE_SQUARES;
  } catch {
    return false;
  }
}

export const extOf = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? '').toLowerCase();

/** The file's name without anything that could pass for markup. */
export const plainName = (name: string) => name.replace(/[\u0000-\u001f<>]/g, '').slice(-FILE_NAME);

/** Takes the words out of a file, or says plainly why it can't. */
export function fileText(name: string, raw: string): Read {
  const ext = extOf(name);
  let t = raw;
  if (ext === 'html' || ext === 'htm') t = t.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  if (ext === 'rtf') t = t.replace(/\\par[d]?\b/g, '\n').replace(/\{\\\*[^{}]*\}/g, '').replace(/\\'[0-9a-f]{2}/gi, '').replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, '');
  t = t.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  // A picture or a PDF read as text is mostly characters that no text file holds.
  const odd = (t.slice(0, 4000).match(/[\u0000-\u0008\u000e-\u001f\ufffd]/g) ?? []).length;
  if (odd > 8) return { error: "That file isn't plain text, so I can't read it. Save it as a PDF, text or CSV file, or paste the words." };
  t = t.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/[ \t]{3,}/g, '  ').replace(/\n{4,}/g, '\n\n\n').trim();
  if (!t) return { error: 'That file is empty.' };
  return { name: plainName(name), text: t.slice(0, FILE_TEXT), cut: t.length > FILE_TEXT };
}

const unxml = (s: string) => s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|lt|gt|quot|apos|amp);/gi, (m, hex, dec) => {
  if (!hex && !dec) return ({ '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&amp;': '&' } as Record<string, string>)[m.toLowerCase()] ?? m;
  const n = hex ? parseInt(hex, 16) : Number(dec);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
});
/** Unpacks one part of a zip, and stops as soon as it is larger than any real document. */
async function inflate(b: Uint8Array, max: number): Promise<Uint8Array | null> {
  const out: Uint8Array[] = [];
  let n = 0;
  const r = new Blob([b as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    n += value.length;
    if (n > max) { void r.cancel(); return null; }
    out.push(value);
  }
  const all = new Uint8Array(n);
  let at = 0;
  for (const x of out) { all.set(x, at); at += x.length; }
  return all;
}
const LOCKED = 'That Word file is locked with a password, or is the older .doc kind. Save it as a .docx without a password, or as a PDF.';
/** The words of a Word file (.docx), which is a zip with the text in one of its parts. */
export async function wordText(name: string, b: Uint8Array): Promise<Read> {
  const bad = { error: "I couldn't read that Word file. Open it in Word, save it as a PDF, and send that." };
  if (b[0] === 0xd0 && b[1] === 0xcf) return { error: LOCKED };
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end >= 0 && end > b.length - 66_000 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0 || v.getUint32(end, true) !== 0x06054b50) return bad;
  try {
    let at = v.getUint32(end + 16, true);
    for (let i = v.getUint16(end + 10, true); i > 0; i--) {
      if (v.getUint32(at, true) !== 0x02014b50) return bad;
      const nameLen = v.getUint16(at + 28, true);
      if (new TextDecoder().decode(b.subarray(at + 46, at + 46 + nameLen)) === 'word/document.xml') {
        const method = v.getUint16(at + 10, true);
        const size = v.getUint32(at + 20, true);
        const local = v.getUint32(at + 42, true);
        const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
        const part = b.subarray(from, from + size);
        const xml = method === 0 ? part : method === 8 ? await inflate(part, 40_000_000) : null;
        if (!xml) return bad;
        const src = new TextDecoder().decode(xml).replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/g, '');
        let t = '';
        for (const m of src.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:(?:br|cr)\b[^>]*\/>|<\/w:(p|tc|tr)>/g)) {
          t += m[1] !== undefined ? unxml(m[1]) : m[0] === '<w:tab/>' ? '\t' : m[2] === 'tc' ? '\u0001' : m[2] === 'tr' ? '\u0002' : '\n';
          if (t.length > FILE_TEXT * 4) break;
        }
        // The cells of a table row stand on one line.
        t = t.replace(/\n?\u0001/g, '\t').replace(/\t?\u0002/g, '\n');
        if (!t.trim()) return { error: "That Word file has no words in it. If it holds pictures, send the picture instead." };
        return fileText(name, t);
      }
      at += 46 + nameLen + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
  } catch {
    /* a damaged file */
  }
  return bad;
}

/** What to say about a file the agent can't take at all, or '' when it can. */
export function refuse(name: string, type: string, size: number): string {
  const ext = extOf(name);
  const words = FILE_TYPES.includes(ext) || type.startsWith('text/');
  if (ext === 'doc') return LOCKED;
  if (!words && !['pdf', 'docx', ...PICTURE_TYPES].includes(ext) && !type.startsWith('image/') && type !== 'application/pdf') return "I can't read that kind of file. I can read PDFs, Word files (.docx), pictures, and text or CSV files. Save it as one of those, or paste the words.";
  if (!size) return 'That file is empty.';
  if (words && size > FILE_BYTES) return 'That file is over 2 MB. Send a smaller part of it.';
  if (size > DOC_BYTES) return 'That file is over 15 MB. Send a smaller one, or just the pages that matter.';
  return '';
}
