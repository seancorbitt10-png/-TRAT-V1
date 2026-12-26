// Sample people, businesses and payments for the practice site (e2e/server.mjs). All of it is made up.
const IDS = ['commercial-roofing', 'commercial-maintenance', 'commercial-cleaning', 'collision-follow-up', 'paid-lead-replies', 'commercial-roofing'];
const NAMES = ['Commercial roofing follow-up', 'Maintenance contract follow-up', 'Cleaning contract follow-up', 'Collision estimate follow-up', 'Paid-lead reply desk', 'Commercial roofing follow-up 2'];
const SENDER = { name: 'Sam Sample', company: 'Sample Follow-up Co.', address: '1 Main St, Woodstock, GA 30188', replyTo: '', booking: '', payment: '', signup: '' };
const uuid = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export async function seed(db, users) {
  const now = Date.now();
  const ago = (d) => new Date(now - d * 864e5).toISOString();
  await db.post('trat_meta', { key: 'schema', value: '2026-12-26' });
  for (const id of Object.values(users)) await db.post('profiles', { user_id: id, plan: 'free', paused: false, paid_businesses: 0, paid_by_business: {} });
  const started = {};
  for (const [i, biz] of IDS.entries()) {
    const inst = i === 5 ? 'commercial-roofing-two' : biz;
    started[inst] = { bizId: biz, name: NAMES[i], at: ago(80 - i) };
    await db.post('desk_copies', { user_id: users.sam, instance_id: inst, business_id: biz, state: 'GA', places: 'woodstock', price_cents: 24900, sales_call: i === 0, sender: SENDER, campaign: { subject: 'A question about {company}', emails: ['Hi, a first email.', 'A second one.', 'A last one.'] }, campaign_at: ago(60) });
    await db.post('desk_clients', { id: uuid(i + 1), user_id: users.sam, business_id: biz, instance_id: inst, status: i === 4 ? 'ready' : 'live', facts: { business: `Sample Client ${i + 1}`, contact: 'Pat', email: `client${i}@example.com`, alertEmail: `client${i}@example.com`, phone: '555-0100', area: 'Woodstock', services: 'Everything', hours: 'Mon to Fri', booking: 'By phone' }, lead_token: 'l' + i, intake_token: 'i'.repeat(20) + i, price_cents: 24900, pay_status: 'active', went_live_at: ago(50), updated_at: ago(50) });
    for (let d = 58; d > 0; d -= 3 + i) await db.post('client_payments', { invoice_id: `in_${i}_${d}`, user_id: users.sam, client_id: uuid(i + 1), business_id: biz, amount_cents: 24900 + (58 - d) * 400 * (i % 3 === 2 ? -0.5 : 1), fee_cents: 2490, paid_at: ago(d) });
  }
  await db.post('desk_leads', { id: uuid(50), client_id: uuid(1), user_id: users.sam, status: 'open', name: 'Riley Roof', email: 'riley@example.com', phone: '555-0111', message: 'We have a leak over the loading dock.', source: 'email', followups: 0, next_at: null, urgent: true, summary: 'Leak over the loading dock, wants a visit this week.', unsub: 'u1' });
  await db.post('desk_messages', { id: uuid(51), lead_id: uuid(50), client_id: uuid(1), user_id: users.sam, kind: 'reply', subject: 'Your leak', body: 'Thanks for writing. We can come by on Thursday.' });
  await db.post('outreach_replies', { id: uuid(60), user_id: users.sam, business_id: IDS[0], instance_id: IDS[0], company: 'Peak Warehouse', from_email: 'jo@example.com', subject: 'Re: A question', text: 'What does it cost?', kind: 'question', summary: 'Asks for the price.', draft: 'It is $249 a month.', status: 'new' });
  await db.post('outreach_queue', { id: uuid(70), user_id: users.sam, business_id: IDS[0], instance_id: IDS[0], company: 'Ridge Storage', city: 'Woodstock', website: 'example.com', step: 1, status: 'queued', stop_reason: '', next_at: new Date(now + 2 * 864e5).toISOString(), last_sent_at: ago(1), source: 'autopilot' });
  await db.post('prospect_pool', { id: 'p1', cat: 'roofing', name: 'Sample Storage', city: 'Woodstock', state: 'GA', zip: '30188', phone: '', website: 'https://example.com', host: 'example.com', email: 'hi@example.com', commercial: 1, bad: false });
  await db.post('booking_pages', { user_id: users.sam, slug: 'sam-sample', name: 'Sam Sample', tz: 'America/New_York', days: [1, 2, 3, 4, 5], start_min: 540, end_min: 1020, notice_hours: 12, enabled: true });
  await db.post('desk_signups', { token: 's'.repeat(24), user_id: users.sam, business_id: IDS[0], instance_id: IDS[0] });
  const work = { [IDS[0]]: { done: [], artifacts: [{ id: 'a1', at: ago(2), taskId: 'agent', title: 'First email', body: 'Hi there', status: 'draft' }], answers: {}, thread: [{ id: 'm1', at: ago(2), role: 'agent', text: 'I wrote your first email.' }] } };
  await db.post('app_state', { user_id: users.sam, state: { v: 2, name: 'Sam Sample', started, work } });
}
