import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from './Logo';
import { Rosette } from './Rosette';
import { LegalLinks } from '../pages/Legal';

/**
 * Every page outside the app: a dark pine page with the logo, and one sheet of paper on it. Used for the new-password
 * screen, booking, client sign-up, the pages for shop owners, the legal pages and page not found.
 */
export function PublicShell({ children, wide = false, seed = 'strat', footer = true, intro }: { children: ReactNode; wide?: boolean; seed?: string; footer?: boolean; intro?: ReactNode }) {
  return (
    <div className="pine relative flex min-h-dvh flex-col overflow-hidden">
      <Rosette seed={seed} rings={18} className="absolute -right-40 -top-40 w-[620px] max-w-none sm:-right-24" />
      <header className="relative mx-auto flex w-full max-w-5xl items-center px-5 pb-2 pt-6 sm:px-8">
        <Link to="/" aria-label="$TRAT home" className="inline-flex rounded no-underline"><Logo size={28} /></Link>
      </header>
      <main className={`relative mx-auto w-full flex-1 px-4 pb-12 pt-6 sm:px-8 sm:pt-10 ${wide ? 'max-w-5xl' : 'max-w-2xl'}`}>
        {intro && <div className="mb-7 px-1">{intro}</div>}
        {children}
      </main>
      {footer && <footer className="relative mx-auto w-full max-w-5xl px-5 pb-8 sm:px-8"><LegalLinks className="text-muted" /></footer>}
    </div>
  );
}
/** The sheet itself. Always paper, so it reads the same in both themes. */
export function Sheet({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section data-theme="light" className={`cert text-fg ${className}`}><div className="relative z-[1] p-6 sm:p-9">{children}</div></section>;
}
