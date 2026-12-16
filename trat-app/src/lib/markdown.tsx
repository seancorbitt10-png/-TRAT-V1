import type { ReactNode } from 'react';

/**
 * A very small Markdown reader for the legal pages: # and ## headings, paragraphs, "- " lists, **bold** and `code`.
 * It builds React elements only (no innerHTML), so nothing in the text can run as code.
 */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|`([^`]+)`/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(m[1] !== undefined ? <strong key={m.index}>{m[1]}</strong> : <code key={m.index}>{m[2]}</code>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ source }: { source: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push(<p key={blocks.length} className="mt-3 max-w-[70ch] text-muted">{inline(para.join(' '))}</p>);
    if (list.length) blocks.push(<ul key={blocks.length} className="mt-3 flex max-w-[70ch] list-disc flex-col gap-1.5 pl-5 text-muted">{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>);
    para = [];
    list = [];
  };
  for (const raw of source.split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) { flush(); continue; }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      blocks.push(h[1].length === 1 ? <h1 key={blocks.length} className="text-[clamp(28px,3.6vw,40px)] leading-tight">{inline(h[2])}</h1> : <h2 key={blocks.length} className="mt-7 text-xl">{inline(h[2])}</h2>);
      continue;
    }
    const li = /^\s*[-*]\s+(.*)$/.exec(line);
    if (li) { if (para.length) { const p = para; para = []; blocks.push(<p key={blocks.length} className="mt-3 max-w-[70ch] text-muted">{inline(p.join(' '))}</p>); } list.push(li[1]); continue; }
    if (list.length) flush();
    para.push(line.trim());
  }
  flush();
  return <>{blocks}</>;
}
