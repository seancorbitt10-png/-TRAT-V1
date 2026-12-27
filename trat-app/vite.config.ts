import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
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

// The PDF reader is large and most people never need it, so it stays out of the page and is fetched from /pdf when someone
// picks a PDF (src/lib/attachBrowser.ts). The files come from the pdfjs-dist package, unchanged.
const PDF_FILES = { 'pdf/pdf.js': 'pdf.min.mjs', 'pdf/pdf.worker.js': 'pdf.worker.min.mjs' };
const pdfFile = (name: string) => readFileSync(fileURLToPath(new URL('./node_modules/pdfjs-dist/legacy/build/' + name, import.meta.url)));
const pdfReader: Plugin = {
  name: 'trat-pdf-reader',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const f = Object.entries(PDF_FILES).find(([to]) => (req.url ?? '').split('?')[0] === '/' + to);
      if (!f) return next();
      res.setHeader('content-type', 'text/javascript');
      res.end(pdfFile(f[1]));
    });
  },
  generateBundle() {
    for (const [fileName, from] of Object.entries(PDF_FILES)) this.emitFile({ type: 'asset', fileName, source: pdfFile(from) });
  },
};

// The single-file build makes the prototype easy to preview and share as one HTML page.
// Run `npm run dev` for normal development.
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile(), securityMeta, pdfReader],
  // Without modern targets, the CSS optimizer keeps only -webkit-backdrop-filter, which Chrome ignores,
  // and the glass panels lose their blur.
  css: { lightningcss: { targets: { chrome: 120 << 16, safari: (18 << 16) | (2 << 8), firefox: 125 << 16, edge: 120 << 16 } } },
  // The browser tests build a practice copy into .practice while `vite` runs, which must not reload the open pages.
  server: { watch: { ignored: ['**/.practice/**', '**/dist/**'] } },
  build: { assetsInlineLimit: 100_000_000, cssTarget: 'chrome120' },
});
