import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Content Security Policy for the standalone build. The hosted preview (VITE_MEMORY) is served inside another page's
// sandbox, which sets its own policy, so it is left alone there. Inline script and style are needed by the single-file build.
// Sign-in and saved data talk to Supabase, so its address is allowed here when it is configured.
const supabaseOrigin = (() => {
  try {
    return process.env.VITE_SUPABASE_URL ? new URL(process.env.VITE_SUPABASE_URL).origin : '';
  } catch {
    return '';
  }
})();
const csp = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  `connect-src 'self'${supabaseOrigin ? ' ' + supabaseOrigin : ''}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');
const securityMeta = {
  name: 'trat-security-meta',
  transformIndexHtml(html: string) {
    if (process.env.VITE_MEMORY) return html;
    return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />\n    <meta name="referrer" content="no-referrer" />`);
  },
};

// The single-file build makes the prototype easy to preview and share as one HTML page.
// Run `npm run dev` for normal development.
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile(), securityMeta],
  // Without modern targets, the CSS optimizer keeps only -webkit-backdrop-filter, which Chrome ignores,
  // and the glass panels lose their blur.
  css: { lightningcss: { targets: { chrome: 120 << 16, safari: (18 << 16) | (2 << 8), firefox: 125 << 16, edge: 120 << 16 } } },
  build: { assetsInlineLimit: 100_000_000, cssTarget: 'chrome120' },
});
