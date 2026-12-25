// Files handed to the agent: words come out, everything else is refused in plain words. Run: node scripts/test-attach.mjs
import { AL } from '../server/agent.ts';
import { extOf, fileText, FILE_BYTES, FILE_NAME, FILE_TEXT, readFile } from '../src/lib/attach.ts';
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
const f = (name, type, text, size = text.length) => ({ name, type, size, text: async () => text });
ok(/PDF/.test((await readFile(f('a.pdf', 'application/pdf', '%PDF'))).error), 'a PDF is refused, with what to do instead');
ok(/2 MB/.test((await readFile(f('a.txt', 'text/plain', 'x', FILE_BYTES + 1))).error), 'a huge file is refused');
ok((await readFile(f('notes', 'text/plain', 'hello'))).text === 'hello', 'text without an ending is read');
console.log(`attached files ok: ${n} checks`);
