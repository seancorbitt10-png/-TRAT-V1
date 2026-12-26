// The words of a PDF, with the PDF reader handed in, so the same code runs in the browser and in scripts/test-attach.mjs.
// A page whose words are only a picture (a scan) comes back as "scan", with its first page still open to be drawn.
import { FILE_TEXT, fileText, plainName, type Read } from './attach.ts';

const PAGES = 40;
interface Item { str?: string; hasEOL?: boolean }
export interface PdfPage {
  getTextContent(): Promise<{ items: Item[] }>;
  getViewport(o: { scale: number }): { width: number; height: number };
  render(o: Record<string, unknown>): { promise: Promise<void> };
}
interface PdfDoc { numPages: number; getPage(n: number): Promise<PdfPage> }
export interface PdfLib { getDocument(o: Record<string, unknown>): { promise: Promise<PdfDoc>; destroy(): Promise<void> } }

export async function readPdf(lib: PdfLib, name: string, data: Uint8Array, draw: (p: PdfPage) => Promise<string | null>, ms = 25_000): Promise<Read> {
  const task = lib.getDocument({ data, isEvalSupported: false, enableXfa: false, disableFontFace: true, verbosity: 0 });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Read>((res) => { timer = setTimeout(() => res({ error: 'That PDF took too long to read. Send just the pages that matter.' }), ms); });
  const work = async (): Promise<Read> => {
    const doc = await task.promise;
    const pages = Math.min(doc.numPages, PAGES);
    let t = '';
    let n = 0;
    while (n < pages && t.length <= FILE_TEXT) {
      const { items } = await (await doc.getPage(++n)).getTextContent();
      t += items.map((x) => (x.str ?? '') + (x.hasEOL ? '\n' : '')).join('') + '\n\n';
    }
    if (t.replace(/\s/g, '').length >= 20) {
      const r = fileText(name, t);
      return 'error' in r ? r : { ...r, cut: r.cut || n < doc.numPages };
    }
    const image = await draw(await doc.getPage(1));
    if (!image) return { error: "That PDF holds pictures instead of words, and I couldn't open them. Send a photo or screenshot of the page." };
    return { name: plainName(name), text: '', image, cut: doc.numPages > 1, note: doc.numPages > 1 ? 'This PDF is a scan, so your agent looks at a picture of the first page only.' : '' };
  };
  try {
    return await Promise.race([work(), late]);
  } catch (e) {
    return { error: (e as { name?: string })?.name === 'PasswordException' ? 'That PDF is locked with a password. Save a copy without one and send that.' : "I couldn't read that PDF. It may be damaged. Try saving it again, or send a screenshot of it." };
  } finally {
    clearTimeout(timer);
    void task.destroy().catch(() => undefined);
  }
}
