// A file the person hands to the agent with a message. Text only: the words are read in the browser and sent with that one
// message, and only the file's name is kept in the chat. Pure, erasable TypeScript, tested in scripts/test-attach.mjs.

/** Shared with the server, which cuts at the same length. */
export const FILE_TEXT = 6000;
export const FILE_NAME = 120;
export const FILE_BYTES = 2_000_000;
export const FILE_TYPES = ['txt', 'csv', 'tsv', 'md', 'json', 'html', 'htm', 'xml', 'log', 'rtf', 'ics', 'vcf', 'eml'];
export interface AgentFile { name: string; text: string; cut: boolean }

export const extOf = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? '').toLowerCase();

/** Takes the words out of a file, or says plainly why it can't. */
export function fileText(name: string, raw: string): AgentFile | { error: string } {
  const ext = extOf(name);
  let t = raw;
  if (ext === 'html' || ext === 'htm') t = t.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  if (ext === 'rtf') t = t.replace(/\\par[d]?\b/g, '\n').replace(/\{\\\*[^{}]*\}/g, '').replace(/\\'[0-9a-f]{2}/gi, '').replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, '');
  t = t.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  // A picture or a PDF read as text is mostly characters that no text file holds.
  const odd = (t.slice(0, 4000).match(/[\u0000-\u0008\u000e-\u001f\ufffd]/g) ?? []).length;
  if (odd > 8) return { error: "That file isn't plain text, so I can't read it. Save it as a text or CSV file, or paste the words." };
  t = t.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/[ \t]{3,}/g, '  ').replace(/\n{4,}/g, '\n\n\n').trim();
  if (!t) return { error: 'That file is empty.' };
  return { name: name.replace(/[\u0000-\u001f<>]/g, '').slice(-FILE_NAME), text: t.slice(0, FILE_TEXT), cut: t.length > FILE_TEXT };
}

export async function readFile(f: File): Promise<AgentFile | { error: string }> {
  if (!FILE_TYPES.includes(extOf(f.name)) && !f.type.startsWith('text/')) return { error: 'I can read text files for now, like TXT, CSV or Markdown. For a PDF, Word file or picture, paste the words instead.' };
  if (f.size > FILE_BYTES) return { error: 'That file is over 2 MB. Send a smaller part of it.' };
  try {
    return fileText(f.name, await f.text());
  } catch {
    return { error: "Your browser couldn't open that file. Try again." };
  }
}
