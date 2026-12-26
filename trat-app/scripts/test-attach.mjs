// Files handed to the agent: words come out of text, PDF and Word files, pictures stay inside the cost limit, and
// everything else is refused in plain words. Drawing pictures needs a browser: see e2e/signed-in.spec.ts.
// Run: node scripts/test-attach.mjs
import { deflateRawSync } from 'node:zlib';
import { AL } from '../server/agent.ts';
import { ACCEPT, DOC_BYTES, extOf, fileText, FILE_BYTES, FILE_NAME, FILE_TEXT, jpegSize, PICTURE_CHARS, pictureOk, PICTURE_SQUARES, pictureSize, refuse, squares, wordText } from '../src/lib/attach.ts';
import { readPdf } from '../src/lib/pdf.ts';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
let n = 0;
const ok = (c, m) => { n++; if (!c) { console.error('FAIL:', m); process.exit(1); } };

ok(FILE_TEXT === AL.fileText && FILE_NAME === AL.fileName, 'the browser and the server cut at the same length');
ok(extOf('A.B.CSV') === 'csv' && extOf('none') === '', 'file endings');
ok(fileText('a.txt', '\uFEFFone\r\ntwo').text === 'one\ntwo', 'plain text');
ok(fileText('a.html', '<style>p{}</style><p>Hi&nbsp;there</p><script>x()</script>').text === 'Hi there', 'a web page keeps its words only');
ok(fileText('a.rtf', '{\\rtf1\\ansi Hello\\par World}').text.replace(/\s+/g, ' ') === 'Hello World', 'rich text keeps its words only');
const long = fileText('a.txt', 'x'.repeat(FILE_TEXT + 5));
ok(long.cut && long.text.length === FILE_TEXT, 'a long file is cut and says so');
ok(/empty/.test(fileText('a.txt', '  \n ').error), 'an empty file');
ok(/plain text/.test(fileText('a.txt', '\u0000\u0001\u0002'.repeat(20)).error), 'a picture named .txt is refused');
ok(!/[<>\n]/.test(fileText('<b>\na.txt', 'x').name), 'a file name carries no markup');

// 1. What is refused before it is opened.
ok(refuse('a.pdf', 'application/pdf', 5) === '' && refuse('a.docx', '', 5) === '' && refuse('a.HEIC', '', 5) === '' && refuse('photo', 'image/png', 5) === '' && refuse('notes', 'text/plain', 5) === '', 'PDFs, Word files, pictures and text are taken');
ok(/\.doc kind/.test(refuse('a.doc', 'application/msword', 5)), 'an old Word file is refused, with what to do instead');
ok(/that kind of file/.test(refuse('a.zip', 'application/zip', 5)) && /that kind of file/.test(refuse('a.exe', '', 5)), 'other kinds are refused');
ok(/2 MB/.test(refuse('a.txt', 'text/plain', FILE_BYTES + 1)) && /15 MB/.test(refuse('a.pdf', 'application/pdf', DOC_BYTES + 1)) && /15 MB/.test(refuse('a.jpg', 'image/jpeg', DOC_BYTES + 1)), 'a huge file is refused');
ok(/empty/.test(refuse('a.pdf', 'application/pdf', 0)), 'an empty file is refused');
ok(['.pdf', '.docx', '.png', '.csv', 'image/*'].every((x) => ACCEPT.split(',').includes(x)), 'the file window offers what can be read');

// 2. Pictures: never dearer than the text a file may bring.
for (const [w, h] of [[4032, 3024], [3024, 4032], [10000, 100], [100, 10000], [1568, 1568], [1, 1], [1200, 900], [8000, 8000]]) {
  const [a, b] = pictureSize(w, h);
  ok(squares(a, b) <= PICTURE_SQUARES && a <= w && b <= h && a >= 1 && b >= 1, `${w} by ${h} fits: ${a} by ${b}`);
  ok(Math.abs(a / b / (w / h) - 1) < 0.03 || Math.min(a, b) < 40, `${w} by ${h} keeps its shape: ${a} by ${b}`);
}
ok(PICTURE_SQUARES * 1.2 <= FILE_TEXT / 4, 'a picture costs no more tokens than the longest text');
const jpeg = (w, h) => 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0, 0xff, 0xda, 0, 2]).toString('base64');
ok(String(jpegSize(Buffer.from(jpeg(640, 480).slice(23), 'base64'))) === '640,480', 'the size is read from the picture itself');
ok(jpegSize(new Uint8Array([1, 2, 3])) === null && jpegSize(new Uint8Array([0xff, 0xd8, 0xff])) === null, 'no size for something else');
ok(pictureOk(jpeg(1000, 800)), 'a picture inside the limit');
ok(!pictureOk(jpeg(4000, 3000)) && !pictureOk(jpeg(0, 10)), 'a picture over the limit, whatever the sender says');
ok(![undefined, 5, '', 'https://example.test/a.jpg', jpeg(9, 9).replace('jpeg', 'png'), jpeg(9, 9).replace('jpeg', 'svg+xml'), 'data:image/jpeg;base64,AAAA', jpeg(9, 9) + '\n<x>'].some(pictureOk), 'only a JPEG data address is a picture');
ok(!pictureOk(jpeg(9, 9) + 'A'.repeat(PICTURE_CHARS)), 'a picture that is too long');

// 3. Word files.
const zip = (files) => {
  const parts = [];
  const dir = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text);
    const data = deflateRawSync(raw);
    const nm = Buffer.from(name);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(nm.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, nm, data);
    dir.push(c, nm);
    at += 30 + nm.length + data.length;
  }
  const d = Buffer.concat(dir);
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, d, e]));
};
const word = (body) => zip({ '[Content_Types].xml': '<x/>', 'word/document.xml': `<w:document><w:body>${body}</w:body></w:document>` });
const p = (t) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
const cell = (t) => `<w:tc>${p(t)}</w:tc>`;
ok((await wordText('a.docx', word(p('Smith &amp; Sons&#8217; roof') + p('Second line')))).text === 'Smith & Sons\u2019 roof\nSecond line', 'the words of a Word file, a line for each paragraph');
ok((await wordText('a.docx', word(`<w:tbl><w:tr>${cell('Gutter')}${cell('$400')}</w:tr><w:tr>${cell('Roof')}${cell('$9,000')}</w:tr></w:tbl>`))).text === 'Gutter\t$400\nRoof\t$9,000', 'a table keeps a line for each row');
const lw = await wordText('a.docx', word(p('word '.repeat(4000))));
ok(lw.cut && lw.text.length === FILE_TEXT, 'a long Word file is cut and says so');
ok(/no words/.test((await wordText('a.docx', word(''))).error), 'a Word file without words');
ok(/couldn't read/.test((await wordText('a.docx', new TextEncoder().encode('not a zip at all, only words'))).error) && /couldn't read/.test((await wordText('a.docx', new Uint8Array(3))).error) && /couldn't read/.test((await wordText('a.docx', zip({ 'other.xml': 'x' }))).error), 'a damaged Word file');
ok(/locked/.test((await wordText('a.docx', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, ...Array(40).fill(0)]))).error), 'a locked Word file');
ok(/couldn't read/.test((await wordText('a.docx', word('x'.repeat(41_000_000)))).error), 'a small file that unpacks to something huge is dropped');

// 4. PDFs, with the same reader the browser uses.
const pdf = (pages) => {
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (const t of pages) {
    const s = t ? `BT /F1 12 Tf 40 700 Td (${t}) Tj ET` : '';
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objs.length + 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
  }
  let out = '%PDF-1.4\n';
  const at = objs.map((o, i) => { const x = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return x; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((a) => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return new TextEncoder().encode(out);
};
const no = async () => null;
const one = await readPdf(pdfjs, 'prices.pdf', pdf(['Gutter cleaning costs 400 dollars', 'Roof repair starts at 900 dollars']), no);
ok(/400 dollars[\s\S]*900 dollars/.test(one.text) && !one.cut && !one.image, 'the words of every page of a PDF');
const many = await readPdf(pdfjs, 'long.pdf', pdf(Array(45).fill('x'.repeat(30))), no);
ok(many.cut && many.text.length > 1000, 'a PDF with too many pages is cut and says so');
const scan = await readPdf(pdfjs, 'scan.pdf', pdf(['', '']), async () => 'data:image/jpeg;base64,AAAA');
ok(scan.image && scan.text === '' && scan.cut && /first page only/.test(scan.note), 'a scan goes along as a picture of page one, and says so');
ok(/pictures instead of words/.test((await readPdf(pdfjs, 'scan.pdf', pdf(['']), no)).error), 'a scan that cannot be drawn');
ok(/couldn't read that PDF/.test((await readPdf(pdfjs, 'a.pdf', new TextEncoder().encode('hello'), no)).error), 'something that is no PDF');
const slow = { getDocument: () => ({ promise: new Promise(() => {}), destroy: async () => {} }) };
ok(/too long/.test((await readPdf(slow, 'a.pdf', new Uint8Array(1), no, 20)).error), 'a PDF that never ends is given up');
const lock = { getDocument: () => ({ promise: Promise.reject(Object.assign(new Error('x'), { name: 'PasswordException' })), destroy: async () => {} }) };
ok(/locked with a password/.test((await readPdf(lock, 'a.pdf', new Uint8Array(1), no)).error), 'a locked PDF');
console.log(`attached files ok: ${n} checks`);
