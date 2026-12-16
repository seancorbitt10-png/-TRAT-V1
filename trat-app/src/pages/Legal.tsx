import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Markdown } from '../lib/markdown';
import privacy from '../../docs/legal/privacy.md?raw';
import terms from '../../docs/legal/terms.md?raw';
import aiUse from '../../docs/legal/ai-use.md?raw';

/** The legal drafts, read straight from docs/legal so the app and the files never drift apart. */
export const LEGAL_PAGES = [
  { id: 'privacy', title: 'Privacy policy', source: privacy },
  { id: 'terms', title: 'Terms of use', source: terms },
  { id: 'ai-use', title: 'How $TRAT uses AI', source: aiUse },
] as const;

export function LegalLinks({ className = '' }: { className?: string }) {
  return (
    <nav aria-label="Legal" className={`flex flex-wrap gap-x-4 gap-y-1 text-sm ${className}`}>
      {LEGAL_PAGES.map((p) => <Link key={p.id} to={`/legal/${p.id}`} className="underline">{p.title}</Link>)}
    </nav>
  );
}

export default function Legal() {
  const { page } = useParams();
  const doc = LEGAL_PAGES.find((p) => p.id === page);
  return (
    <main className="mx-auto flex w-full max-w-[860px] flex-col gap-4 p-4 sm:p-8">
      <Link to="/" className="btn w-fit"><ArrowLeft size={16} aria-hidden /> Back to $TRAT</Link>
      <article className="glass p-7 sm:p-9">
        <p className="m-0 mb-4 rounded-2xl border border-line px-4 py-2 text-sm font-semibold" role="note">Draft — not yet reviewed by a lawyer.</p>
        {doc ? <Markdown source={doc.source.replace(/^Draft — not yet reviewed by a lawyer\.[^\n]*\n/m, '')} /> : <><h1 className="text-3xl">Page not found</h1><p className="mt-3 text-muted">That legal page doesn't exist.</p></>}
      </article>
      <LegalLinks className="px-2" />
    </main>
  );
}
