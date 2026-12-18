// The shops an operator is working with, from first contact to live. Pure functions, erasable TypeScript.
// Shops live inside the running copy's Work, so each copy of missed-call recovery keeps its own list.
import { emptyShop, type ShopSetup } from './shopSetup.ts';
import { cleanOutreach, EMAIL_RE, type Outreach } from './outreach.ts';

export const STAGES = ['new', 'contacted', 'meeting', 'trial', 'live', 'lost'] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = {
  new: 'To contact',
  contacted: 'Contacted',
  meeting: 'Demo set',
  trial: 'Setting up',
  live: 'Live',
  lost: 'Not now',
};

export interface ShopNote {
  at: string;
  text: string;
}
export interface Shop {
  id: string;
  at: string;
  name: string;
  trade: string;
  phone: string;
  website: string;
  /** The owner's business email, from their own public pages. Empty until the operator adds it. */
  email: string;
  stage: Stage;
  /** you: added by the operator. lead: a shop that asked $TRAT for help and was passed to this operator. */
  source: 'you' | 'lead';
  notes: ShopNote[];
  setup: ShopSetup;
  /** Cold email drafts and what has been sent. */
  outreach?: Outreach;
}

export const MAX_SHOPS = 300;
const clip = (s: unknown, n: number) => (typeof s === 'string' ? s.trim().slice(0, n) : '');
/** A valid email, lower-cased, or ''. */
export const safeEmail = (v: unknown) => {
  const e = clip(v, 200).toLowerCase();
  return EMAIL_RE.test(e) ? e : '';
};
const sid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const key = (name: string, phone: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '') + '|' + phone.replace(/\D/g, '').slice(-10);

/** Only https links are kept, so a pasted javascript: or http link never becomes clickable. */
export const safeSite = (s: string) => {
  const v = clip(s, 200);
  if (!v) return '';
  const withScheme = /^[a-z]+:/i.test(v) ? v : 'https://' + v;
  try {
    const u = new URL(withScheme);
    return u.protocol === 'https:' && u.hostname.includes('.') ? u.toString() : '';
  } catch {
    return '';
  }
};

export type AddResult = { shops: Shop[]; id: string } | { error: 'name_required' | 'duplicate' | 'full' };

export function addShop(shops: Shop[], input: { name: string; trade?: string; phone?: string; website?: string; email?: string; note?: string; source?: Shop['source'] }, now: string): AddResult {
  const name = clip(input.name, 80);
  if (!name) return { error: 'name_required' };
  const phone = clip(input.phone, 30);
  if (shops.some((s) => key(s.name, s.phone) === key(name, phone))) return { error: 'duplicate' };
  if (shops.length >= MAX_SHOPS) return { error: 'full' };
  const id = sid();
  const trade = clip(input.trade, 60);
  const shop: Shop = {
    id,
    at: now,
    name,
    trade,
    phone,
    website: safeSite(input.website ?? ''),
    email: safeEmail(input.email),
    stage: 'new',
    source: input.source === 'lead' ? 'lead' : 'you',
    notes: input.note?.trim() ? [{ at: now, text: clip(input.note, 600) }] : [],
    setup: { ...emptyShop(), name, trade },
  };
  return { shops: [shop, ...shops], id };
}

export const setStage = (shops: Shop[], id: string, stage: Stage, now: string): Shop[] =>
  shops.map((s) => (s.id === id && s.stage !== stage ? { ...s, stage, notes: [{ at: now, text: `Moved to ${STAGE_LABEL[stage]}.` }, ...s.notes].slice(0, 50) } : s));

export const addNote = (shops: Shop[], id: string, text: string, now: string): Shop[] =>
  text.trim() ? shops.map((s) => (s.id === id ? { ...s, notes: [{ at: now, text: clip(text, 600) }, ...s.notes].slice(0, 50) } : s)) : shops;

export const setSetup = (shops: Shop[], id: string, setup: ShopSetup): Shop[] => shops.map((s) => (s.id === id ? { ...s, setup } : s));

export const setEmail = (shops: Shop[], id: string, email: string): Shop[] => shops.map((s) => (s.id === id ? { ...s, email: safeEmail(email) } : s));

export const setOutreach = (shops: Shop[], id: string, outreach: Outreach | undefined): Shop[] => shops.map((s) => (s.id === id ? { ...s, outreach: cleanOutreach(outreach) } : s));

export const removeShop = (shops: Shop[], id: string): Shop[] => shops.filter((s) => s.id !== id);

export function stageCounts(shops: Shop[]): Record<Stage, number> {
  const c = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>;
  for (const s of shops) if (STAGES.includes(s.stage)) c[s.stage]++;
  return c;
}

/** Shops from storage or another device: anything malformed is dropped, never trusted. */
export function cleanShops(raw: unknown): Shop[] {
  if (!Array.isArray(raw)) return [];
  const out: Shop[] = [];
  for (const r of raw.slice(0, MAX_SHOPS)) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const name = clip(o.name, 80);
    if (!name || typeof o.id !== 'string') continue;
    const stage = STAGES.includes(o.stage as Stage) ? (o.stage as Stage) : 'new';
    const setup = o.setup && typeof o.setup === 'object' ? { ...emptyShop(), ...(o.setup as Partial<ShopSetup>) } : { ...emptyShop(), name };
    for (const k of Object.keys(setup) as (keyof ShopSetup)[]) if (typeof setup[k] !== 'string') setup[k] = '';
    out.push({
      id: o.id.slice(0, 40),
      at: clip(o.at, 40),
      name,
      trade: clip(o.trade, 60),
      phone: clip(o.phone, 30),
      website: safeSite(typeof o.website === 'string' ? o.website : ''),
      email: safeEmail(o.email),
      stage,
      source: o.source === 'lead' ? 'lead' : 'you',
      notes: (Array.isArray(o.notes) ? o.notes : []).filter((n) => n && typeof n.text === 'string').slice(0, 50).map((n) => ({ at: clip(n.at, 40), text: clip(n.text, 600) })),
      setup,
      ...(cleanOutreach(o.outreach) ? { outreach: cleanOutreach(o.outreach) } : {}),
    });
  }
  return out;
}
