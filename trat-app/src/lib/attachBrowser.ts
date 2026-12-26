// The parts of reading a file that need the browser: drawing a picture smaller, and the PDF reader, which is fetched from
// this site only when someone picks a PDF (vite.config.ts puts it at /pdf).
import { extOf, fileText, pictureSize, PICTURE_CHARS, plainName, refuse, wordText, type Read } from './attach';
import { readPdf, type PdfLib, type PdfPage } from './pdf';
import { drawPicture, jpegUnder } from './photos';

let reader: Promise<PdfLib> | null = null;
function pdfLib(): Promise<PdfLib> {
  reader ??= (async () => {
    const at = '/pdf/pdf.js';
    const m = (await import(/* @vite-ignore */ at)) as PdfLib & { GlobalWorkerOptions: { workerSrc: string } };
    m.GlobalWorkerOptions.workerSrc = '/pdf/pdf.worker.js';
    return m;
  })();
  reader.catch(() => { reader = null; });
  return reader;
}
async function drawPage(p: PdfPage): Promise<string | null> {
  const one = p.getViewport({ scale: 1 });
  const [w] = pictureSize(one.width * 4, one.height * 4);
  const viewport = p.getViewport({ scale: w / one.width });
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = pictureSize(Math.floor(viewport.width), Math.floor(viewport.height));
  await p.render({ canvas, viewport, background: '#fff' }).promise;
  return jpegUnder(canvas, PICTURE_CHARS);
}

export async function readFile(f: File): Promise<Read> {
  const no = refuse(f.name, f.type, f.size);
  if (no) return { error: no };
  const ext = extOf(f.name);
  try {
    if (ext === 'pdf' || f.type === 'application/pdf') {
      const lib = await pdfLib().catch(() => null);
      if (!lib) return { error: "I couldn't load the part that reads PDFs. Check your connection and try again." };
      return await readPdf(lib, f.name, new Uint8Array(await f.arrayBuffer()), drawPage);
    }
    if (ext === 'docx') return await wordText(f.name, new Uint8Array(await f.arrayBuffer()));
    if (f.type.startsWith('image/') && f.type !== 'image/svg+xml') {
      const c = await drawPicture(f, pictureSize);
      if (!c) return { error: "Your browser can't open that picture. Send it as a JPG or PNG, or take a screenshot of it." };
      const image = jpegUnder(c, PICTURE_CHARS);
      return image ? { name: plainName(f.name), text: '', cut: false, image } : { error: "I couldn't make that picture small enough to send. Crop it to the part that matters." };
    }
    return fileText(f.name, await f.text());
  } catch {
    return { error: "Your browser couldn't open that file. Try again." };
  }
}
