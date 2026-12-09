import { useState } from 'react';
import { FileText, PlayCircle } from 'lucide-react';
import { CONTENT } from '../lib/businesses';

export default function Content() {
  const [id, setId] = useState(CONTENT[0].id);
  const open = CONTENT.find((c) => c.id === id) ?? CONTENT[0];
  return (
    <div className="flex flex-col gap-4">
      <header className="glass px-7 py-6 sm:px-9">
        <h1 className="text-[clamp(28px,3.6vw,44px)] leading-none">Content</h1>
        <p className="mt-3 max-w-[64ch] text-muted">Straight answers on how $TRAT works and what to expect. The same material goes on the $TRAT YouTube channel.</p>
      </header>
      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {CONTENT.map((c) => {
            const Icon = c.kind === 'video' ? PlayCircle : FileText;
            return (
              <li key={c.id}>
                <button
                  onClick={() => setId(c.id)}
                  aria-pressed={c.id === id}
                  className="glass flex w-full gap-4 !rounded-[22px] p-5 text-left transition-colors hover:!bg-[var(--panel-hover)]"
                  style={c.id === id ? { borderColor: 'var(--line-strong)' } : undefined}
                >
                  <Icon size={22} className="mt-0.5 shrink-0 text-muted" aria-hidden />
                  <span>
                    <span className="block font-bold">{c.title}</span>
                    <span className="mt-1 block text-sm text-muted">{c.summary}</span>
                    <span className="mt-2 block text-xs text-faint">{c.comingSoon ? 'Video, coming soon' : `${c.kind === 'video' ? 'Video' : 'Article'}, ${c.minutes} min`}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <article className="glass p-7 sm:p-9">
          <h2 className="text-3xl">{open.title}</h2>
          {open.comingSoon && <p className="mt-3 inline-block rounded-full border border-line px-3 py-1 text-xs font-semibold text-muted">Coming soon</p>}
          <div className="mt-5 flex max-w-[62ch] flex-col gap-4 text-[15px] leading-relaxed">
            {open.body.map((p, i) => <p key={i} className="m-0">{p}</p>)}
          </div>
        </article>
      </div>
    </div>
  );
}
