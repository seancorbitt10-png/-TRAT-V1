// A shop's setup for missed-call recovery: the only facts the text assistant may use. Shared by the browser and the server.
// Erasable TypeScript only.

/** What a shop told us about itself. The AI may only use these facts. */
export interface ShopSetup {
  name: string;
  trade: string;
  area: string;
  hours: string;
  services: string;
  /** What the shop does with emergencies (for example: "gas smell or flooding: tell them to call 911 and the owner's cell"). */
  emergency: string;
  /** How a job gets booked (for example: "the office calls back to confirm a time"). */
  booking: string;
  /** Prices the owner is happy to share by text. Empty means never give a price. */
  prices: string;
  /** The first text a missed caller gets. */
  greeting: string;
}

export const SHOP_FIELDS: { key: keyof ShopSetup; label: string; max: number; required: boolean; hint: string }[] = [
  { key: 'name', label: 'Shop name', max: 80, required: true, hint: 'As callers know it' },
  { key: 'trade', label: 'Trade', max: 60, required: true, hint: 'HVAC, plumbing, electrical, roofing…' },
  { key: 'area', label: 'Service area', max: 200, required: true, hint: 'Towns or ZIP codes it serves' },
  { key: 'hours', label: 'Hours', max: 200, required: true, hint: 'Office hours, and whether it takes after-hours work' },
  { key: 'services', label: 'Services', max: 600, required: true, hint: 'What it does, and what it does not do' },
  { key: 'emergency', label: 'Emergencies', max: 400, required: true, hint: 'What counts as urgent and what the shop wants done' },
  { key: 'booking', label: 'How jobs get booked', max: 300, required: true, hint: 'For example: the office calls back to confirm a time' },
  { key: 'prices', label: 'Prices it may share', max: 400, required: false, hint: 'Leave empty and the AI never gives a price' },
  { key: 'greeting', label: 'First text', max: 300, required: true, hint: 'Sent to a missed caller right away' },
];

export const emptyShop = (): ShopSetup => ({ name: '', trade: '', area: '', hours: '', services: '', emergency: '', booking: '', prices: '', greeting: '' });

/** Cleans a shop setup from the browser or the database. Returns the setup and the list of required fields still empty. */
export function parseShop(raw: unknown): { shop: ShopSetup; missing: string[] } {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const shop = emptyShop();
  const missing: string[] = [];
  for (const f of SHOP_FIELDS) {
    const v = typeof o[f.key] === 'string' ? (o[f.key] as string).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, f.max) : '';
    shop[f.key] = v;
    if (f.required && !v) missing.push(f.key);
  }
  return { shop, missing };
}

/** A sensible first text, written by the app. The owner can change it. */
export const defaultGreeting = (name: string) =>
  `Hi, this is ${name || '[shop name]'}. Sorry we missed your call! This is our automated text assistant. What can we help you with? Reply STOP to opt out.`;
