// Finds a company's public contact email on its own website: the home page, then its contact page. Reads only what the
// company published for visitors, obeys robots.txt, and skips any site that says it does not want such emails.
// Only https, only public addresses, small and quick. Erasable TypeScript only.
import { EMAIL_RE } from '../src/lib/outreach.ts';

export type Get = (url: string) => Promise<{ status: number; location?: string; type?: string; body: string } | null>;
const UA = 'TRATcontact/1.0';
const NO_THANKS = /\b(?:no|not?|never|don'?t)\b[^.<>]{0,60}\b(?:unsolicited|solicitation|solicitors|harvest|sell or transfer (?:e-?mail )?addresses)|will not (?:give|sell|transfer)[^.<>]{0,80}addresses|unsolicited (?:commercial )?e-?mails? (?:is|are) (?:not|prohibited)/i;
const JUNK = /\.(png|jpe?g|gif|webp|svg|css|js)$|^(?:no-?reply|donotreply|postmaster|abuse|privacy|webmaster|example|user|name|email|you|your)@|@(?:example|sentry|wixpress|godaddy|squarespace|domain|email|yourdomain|company|mysite)\b|sentry|wixpress/i;
const PREFER = ['info', 'contact', 'office', 'hello', 'sales', 'service', 'admin', 'estimates', 'support'];

/** True for addresses inside private networks, which a listing could be made to point at. */
export function privateIp(ip: string): boolean {
  const s = ip.toLowerCase().replace(/^::ffff:/, '');
  if (s.includes(':')) return s === '::' || s === '::1' || /^(f[cd]|fe[89ab]|ff|64:ff9b|2001:db8|2002)/.test(s);
  const p = s.split('.').map(Number);
  if (p.length !== 4 || p.some((x) => !(x >= 0 && x <= 255))) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19));
}

/** One https request to a public address, never following a redirect by itself. The address it connects to is the one checked. */
export const realGet: Get = async (url) => {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || (u.port && u.port !== '443') || u.username) return null;
    const [{ lookup }, https] = await Promise.all([import('node:dns/promises'), import('node:https')]);
    const ips = await lookup(u.hostname, { all: true });
    if (!ips.length || ips.some((x) => privateIp(x.address))) return null;
    const ip = ips[0];
    return await new Promise((done) => {
      const req = https.request({ host: u.hostname, path: u.pathname + u.search, method: 'GET', headers: { 'user-agent': UA, accept: 'text/html,text/plain' }, timeout: 5000, lookup: ((_h: string, o: { all?: boolean }, cb: (...a: unknown[]) => void) => (o?.all ? cb(null, [ip]) : cb(null, ip.address, ip.family))) as never }, (r) => {
        let body = '';
        let n = 0;
        r.setEncoding('utf8');
        const end = () => done({ status: r.statusCode ?? 0, location: r.headers.location, type: String(r.headers['content-type'] ?? ''), body });
        r.on('data', (c: string) => { body += c; n += c.length; if (n > 600_000) { r.destroy(); end(); } });
        r.on('end', end);
        r.on('error', () => done(null));
      });
      const t = setTimeout(() => req.destroy(), 7000);
      req.on('close', () => clearTimeout(t));
      req.on('timeout', () => req.destroy());
      req.on('error', () => done(null));
      req.end();
    });
  } catch {
    return null;
  }
};

async function follow(get: Get, url: string): Promise<{ url: string; body: string } | null> {
  let at = url;
  for (let i = 0; i < 4; i++) {
    const r = await get(at);
    if (!r) return null;
    if (r.status >= 300 && r.status < 400 && r.location) {
      try { at = new URL(r.location, at).toString().replace(/^http:/, 'https:'); } catch { return null; }
      continue;
    }
    return r.status === 200 && (!r.type || /html|text/i.test(r.type)) ? { url: at, body: r.body } : null;
  }
  return null;
}
/** Whether robots.txt lets this reader open a path. No file means yes. */
export function robotsAllows(txt: string, path: string): boolean {
  let mine = false;
  let inGroup = false;
  let best = { len: -1, ok: true };
  for (const line of txt.split('\n')) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*([^#]*)/i.exec(line);
    if (!m) continue;
    const k = m[1].toLowerCase();
    const v = m[2].trim();
    if (k === 'user-agent') {
      if (!inGroup) mine = false;
      inGroup = true;
      if (v === '*' || UA.toLowerCase().startsWith(v.toLowerCase())) mine = true;
      continue;
    }
    inGroup = false;
    if (!mine || !v) continue;
    const rule = new RegExp('^' + v.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$$/, '$'));
    if (v.length > best.len && rule.test(path)) best = { len: v.length, ok: k === 'allow' };
  }
  return best.ok;
}
const text = (h: string) => h.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ').replace(/&#64;|&commat;/gi, '@').replace(/&#46;|&period;/gi, '.');
export function emailsIn(html: string, host: string): string[] {
  const t = text(html);
  const found = new Set<string>();
  for (const m of t.matchAll(/mailto:([^"'?\s>]+)/gi)) { try { found.add(decodeURIComponent(m[1]).trim().toLowerCase()); } catch { /* a broken link */ } }
  for (const m of t.replace(/<[^>]+>/g, ' ').matchAll(/[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}/gi)) found.add(m[0].toLowerCase());
  const root = host.replace(/^www\./, '');
  const free = /@(gmail|yahoo|outlook|hotmail|aol|icloud|comcast|att|bellsouth|sbcglobal|verizon|msn|live|me)\./;
  // Only the company's own domain, or a free mail address it published itself. Anything else is likely someone else's.
  const good = [...found].filter((e) => EMAIL_RE.test(e) && !JUNK.test(e) && (e.endsWith('@' + root) || e.endsWith('.' + root) || free.test(e)));
  const rank = (e: string) => (e.endsWith('@' + root) ? 0 : 20) + (PREFER.includes(e.split('@')[0]) ? PREFER.indexOf(e.split('@')[0]) : 12);
  return good.sort((a, b) => rank(a) - rank(b)).slice(0, 3);
}
export type Found = { email: string } | { email: ''; why: 'unreachable' | 'asked_not_to' | 'none' };
export async function findEmail(website: string, get: Get = realGet): Promise<Found> {
  let home: URL;
  try { home = new URL(/^[a-z]+:/i.test(website) ? website : 'https://' + website); } catch { return { email: '', why: 'unreachable' }; }
  home.protocol = 'https:';
  const robots = await get(home.origin + '/robots.txt');
  const rules = robots?.status === 200 && !/<html/i.test(robots.body) ? robots.body : '';
  if (!robotsAllows(rules, home.pathname || '/')) return { email: '', why: 'asked_not_to' };
  const first = await follow(get, home.toString());
  if (!first) return { email: '', why: 'unreachable' };
  const at = new URL(first.url);
  if (NO_THANKS.test(text(first.body).replace(/<[^>]+>/g, ' '))) return { email: '', why: 'asked_not_to' };
  const here = emailsIn(first.body, at.hostname);
  if (here[0]) return { email: here[0] };
  for (const m of first.body.matchAll(/href=["']([^"'#]{1,200})["']/gi)) {
    if (!/contact|about/i.test(m[1])) continue;
    let u: URL;
    try { u = new URL(m[1], at); } catch { continue; }
    if (u.hostname !== at.hostname || !robotsAllows(rules, u.pathname)) continue;
    const page = await follow(get, u.toString().replace(/^http:/, 'https:'));
    if (!page) break;
    if (NO_THANKS.test(text(page.body).replace(/<[^>]+>/g, ' '))) return { email: '', why: 'asked_not_to' };
    const e = emailsIn(page.body, at.hostname)[0];
    return e ? { email: e } : { email: '', why: 'none' };
  }
  return { email: '', why: 'none' };
}
