// A tiny stand-in for the database's REST interface, shared by the server tests. Not a test by itself.
export function fakeDb(start = Date.UTC(2026, 11, 23, 12, 0, 0)) {
  const t = {};
  const fns = {};
  const tab = (name) => (t[name] ??= []);
  const splitTop = (s) => { const out = []; let d = 0; let cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d) { out.push(cur); cur = ''; } else cur += ch; } if (cur) out.push(cur); return out; };
  const val = (row, k) => { const m = k.split('->>'); const x = m.length > 1 ? row[m[0]]?.[m[1]] ?? '' : row[k]; return x === null || x === undefined ? null : String(x); };
  const test = (row, k, expr) => {
    if (expr.startsWith('not.')) return !test(row, k, expr.slice(4));
    const i = expr.indexOf('.');
    const op = expr.slice(0, i);
    const v = expr.slice(i + 1).replace(/^"|"$/g, '');
    const s = val(row, k);
    if (op === 'is') return v === 'null' ? s === null : s === v;
    if (op === 'eq') return s === v;
    if (op === 'neq') return s !== null && s !== v;
    if (op === 'lte') return s !== null && s <= v;
    if (op === 'gte') return s !== null && s >= v;
    if (op === 'in') return v.replace(/^\(|\)$/g, '').split(',').map((y) => y.replace(/^"|"$/g, '')).includes(s);
    if (op === 'ilike') return s !== null && (v.includes('*') ? s.toLowerCase().includes(v.replace(/\*/g, '').toLowerCase()) : s.toLowerCase() === v.toLowerCase());
    throw new Error('fake db: unknown filter ' + expr);
  };
  const cond = (row, c) => {
    if (c.startsWith('and(')) return splitTop(c.slice(4, -1)).every((x) => cond(row, x));
    if (c.startsWith('or(')) return splitTop(c.slice(3, -1)).some((x) => cond(row, x));
    const i = c.indexOf('.');
    return test(row, c.slice(0, i), c.slice(i + 1));
  };
  const find = (path) => {
    const [name, qs = ''] = path.split('?');
    let limit = Infinity;
    let order = [];
    let rows = tab(name);
    for (const part of qs.split('&').filter(Boolean)) {
      const k = part.slice(0, part.indexOf('='));
      const v = decodeURIComponent(part.slice(part.indexOf('=') + 1));
      if (k === 'select' || k === 'on_conflict') continue;
      if (k === 'limit') limit = Number(v);
      else if (k === 'order') order = v.split(',').map((x) => x.split('.'));
      else if (k === 'or') rows = rows.filter((r) => cond(r, 'or' + v));
      else if (k === 'and') rows = rows.filter((r) => cond(r, 'and' + v));
      else rows = rows.filter((r) => test(r, k, v));
    }
    if (order.length) rows = [...rows].sort((a, b) => { for (const [k, dir] of order) { const x = val(a, k) ?? ''; const y = val(b, k) ?? ''; if (x !== y) return (x < y ? -1 : 1) * (dir === 'desc' ? -1 : 1); } return 0; });
    return { name, rows, limit };
  };
  // The columns the real tables fill in by themselves (supabase/schema.sql).
  const DEFAULTS = {
    cold_inboxes: () => ({ id: crypto.randomUUID(), user_id: null, instance_id: null, last_uid: 0, uid_validity: '', last_sent_at: null, last_check_at: null }),
    desk_copies: () => ({ inboxes: 1, autopilot: false, auto_reply: false, sales_call: false, buy_leads: false, leads_max: 2, campaign_at: null, removed_at: null, last_fill_at: null, last_lead_at: null, sender: {}, state: '', places: '', price_cents: null }),
    outreach_queue: () => ({ inbox_id: null, thread_id: '' }),
    desk_clients: () => ({ pay_status: 'none' }),
  };
  let clock = 0;
  const post = async (table, row, prefer = '') => {
    const name = table.split('?')[0];
    const conflict = /on_conflict=([^&]+)/.exec(table)?.[1]?.split(',');
    for (const r of Array.isArray(row) ? row : [row]) {
      const full = { created_at: new Date(start + clock++).toISOString(), ...(DEFAULTS[name]?.() ?? {}), ...r };
      if (conflict) {
        const old = tab(name).find((x) => conflict.every((c) => x[c] === full[c]));
        if (old) { if (prefer.includes('merge')) Object.assign(old, r); continue; }
      }
      tab(name).push(full);
    }
    return true;
  };
  return {
    t, fns,
    async get(path) { const f = find(path); return f.rows.slice(0, f.limit).map((r) => structuredClone(r)); },
    async count(path) { return find(path).rows.length; },
    post,
    async patch(path, patch) { for (const r of find(path).rows) Object.assign(r, patch); return true; },
    async take(path, patch) { const { rows } = find(path); for (const r of rows) Object.assign(r, patch); return rows.length; },
    async del(path) { const { name, rows } = find(path); t[name] = tab(name).filter((r) => !rows.includes(r)); return true; },
    async rpc(fn, args) { return fns[fn] ? fns[fn](args) : null; },
  };
}
