import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from './Logo';
import { LegalLinks } from '../pages/Legal';

/**
 * Every page outside the app: the black page with its faint map lines, the logo, and panes of black glass on it. Used for the new-password
 * screen, booking, client sign-up, the pages for shop owners, the legal pages and page not found.
 */
export function PublicShell({ children, wide = false, footer = true, intro }: { children: ReactNode; wide?: boolean; footer?: boolean; intro?: ReactNode }) {
  return (
    <div className="map relative flex min-h-dvh flex-col overflow-hidden">
      <header className="relative mx-auto flex w-full max-w-[1240px] items-center px-5 pb-1 pt-6 sm:px-8 sm:pt-8">
        <Link to="/" aria-label="$TRAT home" className="inline-flex rounded-xl no-underline"><Logo size={56} /></Link>
      </header>
      <main className={`relative mx-auto w-full flex-1 px-4 pb-12 pt-6 sm:px-8 sm:pt-10 ${wide ? 'max-w-[1240px]' : 'max-w-3xl'}`}>
        {intro && <div className="mb-7 px-1">{intro}</div>}
        {children}
      </main>
      {footer && <footer className="relative mx-auto w-full max-w-[1240px] px-5 pb-8 sm:px-8"><LegalLinks className="text-muted" /></footer>}
    </div>
  );
}
/** One pane on a public page. */
export function Sheet({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`panel p-6 sm:p-9 ${className}`}>{children}</section>;
}
