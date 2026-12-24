import { Link, useParams } from 'react-router-dom';
import { PublicShell, Sheet } from '../components/PublicShell';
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
    <nav aria-label="Legal" className={`flex flex-wrap gap-x-6 gap-y-2 text-[15px] ${className}`}>
      {LEGAL_PAGES.map((p) => <Link key={p.id} to={`/legal/${p.id}`} className="link">{p.title}</Link>)}
    </nav>
  );
}

export default function Legal() {
  const { page } = useParams();
  const doc = LEGAL_PAGES.find((p) => p.id === page);
  return (
    <PublicShell wide seed="legal">
      <Sheet className="mx-auto max-w-[860px]">
        <p className="m-0 mb-6 border-b border-line pb-4 font-bold" role="note">Draft — not yet reviewed by a lawyer.</p>
        {doc ? <Markdown source={doc.source.replace(/^Draft — not yet reviewed by a lawyer\.[^\n]*\n/m, '')} /> : <><h1>This page doesn't exist</h1><p className="mt-3 text-muted">Pick one of the pages below.</p></>}
      </Sheet>
    </PublicShell>
  );
}
