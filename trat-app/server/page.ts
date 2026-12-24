// The small public pages the server draws itself (unsubscribe links in emails), in the same look as the app.
// No script, no outside files. Erasable TypeScript only.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function plainPage(title: string, text: string, form?: { action: string; label: string }): string {
  const button = form ? `<form method="post" action="${esc(form.action)}"><button type="submit">${esc(form.label)}</button></form>` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#0b2a22;color:#f4f0e6;font:17px/1.55 Archivo,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
header{padding:22px 24px;border-bottom:1px solid #2b4f44;font-weight:700;letter-spacing:.02em}main{max-width:34rem;margin:0 auto;padding:clamp(40px,12vh,120px) 24px}
h1{font-size:clamp(28px,6vw,40px);line-height:1.1;margin:0 0 14px;letter-spacing:-.01em;text-wrap:balance}p{margin:0 0 26px;color:#c4d0c8;max-width:52ch}
button{font:inherit;font-weight:700;min-height:48px;padding:0 24px;border:0;border-radius:6px;background:#ffb81c;color:#0b2a22;cursor:pointer}button:hover{background:#ffc94d}button:focus-visible{outline:3px solid #f4f0e6;outline-offset:3px}
</style></head><body><header>$TRAT</header><main><h1>${esc(title)}</h1><p>${esc(text)}</p>${button}</main></body></html>`;
}
