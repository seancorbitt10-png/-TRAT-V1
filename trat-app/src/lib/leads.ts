// Browser side of enquiries: shop owners who asked $TRAT for a service, and the ones passed to this user.

export interface Lead {
  id: string;
  created_at: string;
  status: string;
  business_name: string;
  contact_name: string;
  phone: string;
  email: string;
  trade: string;
  area: string;
  message: string;
  business_id?: string;
  state?: string;
  website?: string;
  instance_id?: string;
  assigned_at?: string;
  price_cents?: number;
  report?: string;
  credited_at?: string | null;
}

export async function getLeads(token: string): Promise<{ leads: Lead[] } | { error: string }> {
  const res = await fetch('/api/leads', { headers: token ? { authorization: 'Bearer ' + token } : {} }).catch(() => null);
  if (!res) return { error: 'network' };
  const j = (await res.json().catch(() => ({}))) as { leads?: Lead[]; error?: string };
  return res.ok && Array.isArray(j.leads) ? { leads: j.leads } : { error: j.error || 'failed' };
}

export interface ShopRequestForm {
  business_name: string;
  contact_name: string;
  phone: string;
  email: string;
  trade: string;
  area: string;
  message: string;
  consent: boolean;
  business_id: string;
  state: string;
  website: string;
  /** Where the visit came from, and whether that was a paid ad. */
  source: string;
  ad: boolean;
  /** Hidden from people. Bots fill it in. */
  company_site: string;
}

export async function sendShopRequest(f: ShopRequestForm): Promise<'ok' | string> {
  const res = await fetch('/api/leads', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(f) }).catch(() => null);
  if (!res) return 'network';
  const j = (await res.json().catch(() => ({}))) as { error?: string };
  return res.ok ? 'ok' : j.error || 'failed';
}
