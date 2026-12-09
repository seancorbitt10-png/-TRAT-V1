import type { Business, ContentItem } from '../types';
import contentJson from '../data/content.json';

// Every JSON file in data/businesses is a business. Add a file, get a box in the catalog.
const modules = import.meta.glob<{ default: Business }>('../data/businesses/*.json', { eager: true });

export const BUSINESSES: Business[] = Object.values(modules)
  .map((m) => m.default)
  .sort((a, b) => a.name.localeCompare(b.name));

export const getBusiness = (id: string) => BUSINESSES.find((b) => b.id === id);
export const CONTENT = contentJson as ContentItem[];

export const money = (n: number, cents = false) =>
  (n < 0 ? '-' : '') +
  '$' +
  Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });

export const range = (r: { min?: number; max?: number; low?: number; high?: number }) => {
  const a = r.min ?? r.low ?? 0;
  const b = r.max ?? r.high ?? 0;
  return a === b ? money(a) : `${money(a)}-${money(b)}`;
};
