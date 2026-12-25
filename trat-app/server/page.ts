// The small public pages the server draws itself (unsubscribe links in emails), in the same look as the app.
// No script, no outside files. Erasable TypeScript only.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function plainPage(title: string, text: string, form?: { action: string; label: string }): string {
  const button = form ? `<form method="post" action="${esc(form.action)}"><button type="submit">${esc(form.label)}</button></form>` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#000;color:#f7f7f7;font:17px/1.55 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
header{padding:26px 24px 0;text-align:center;font-weight:800;font-size:24px;letter-spacing:.01em}header b{color:#8336f8}main{max-width:34rem;margin:clamp(24px,7vh,72px) auto;width:calc(100% - 28px);padding:34px 30px;border:1px solid #858585;border-radius:25px;background:#050506}
h1{font-size:clamp(28px,6vw,40px);line-height:1.1;margin:0 0 14px;letter-spacing:-.01em;text-wrap:balance}p{margin:0 0 26px;color:#c6c6cb;max-width:52ch}
button{font:inherit;font-weight:700;min-height:48px;padding:0 24px;border:1px solid #6b24e6;border-radius:24px;background:#4f18bf;color:#fff;cursor:pointer}button:hover{background:#5c1fd6}button:focus-visible{outline:3px solid #b98aff;outline-offset:3px}
</style></head><body><header><b>$</b>TRAT</header><main><h1>${esc(title)}</h1><p>${esc(text)}</p>${button}</main></body></html>`;
}
