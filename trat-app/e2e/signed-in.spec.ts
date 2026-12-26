// The signed-in app against the practice site (e2e/server.mjs): the real pages and server code, made-up people and
// payments, and stand-ins for Supabase and the AI.
import { expect, test, type Page } from '@playwright/test';

const HERE = 'http://localhost:4320';
test.use({ baseURL: HERE });
async function signIn(page: Page, who: string) {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Sign in' }).or(page.getByRole('button', { name: 'Sign in', exact: true })).first().click();
  await page.getByLabel('Email').fill(`${who}@example.com`);
  await page.getByLabel(/^Password/).first().fill('practice-password');
  await page.locator('form').getByRole('button', { name: 'Sign in' }).last().click();
  await expect(page.getByRole('heading', { name: 'Overall Performance' })).toBeVisible();
}
const row = (page: Page) => page.locator('.card-row');
const at = (page: Page) => row(page).evaluate((e) => e.scrollLeft);
/** A plain picture made in the page, so the tests carry no image files. */
const picture = async (page: Page, w: number, h: number, color: string) => Buffer.from((await page.evaluate(([W, H, c]) => {
  const x = document.createElement('canvas');
  x.width = W as number;
  x.height = H as number;
  const g = x.getContext('2d')!;
  g.fillStyle = c as string;
  g.fillRect(0, 0, x.width, x.height);
  return x.toDataURL('image/png').split(',')[1];
}, [w, h, color] as const)), 'base64');

test('the business cards glide, rest under the pointer and hold for the chosen one', async ({ page, isMobile }) => {
  await signIn(page, 'sam');
  await expect(row(page)).toHaveAttribute('data-moving', 'true');
  await page.mouse.move(5, 5); // the pointer was left where the row is now, which holds it still
  await expect(row(page).getByRole('button')).toHaveCount(6); // the second round is hidden from assistive tech
  const a = await at(page);
  await page.waitForTimeout(700);
  expect(await at(page)).not.toBe(a);
  if (!isMobile) {
    await row(page).hover();
    await page.waitForTimeout(100);
    const b = await at(page);
    await page.waitForTimeout(500);
    expect(await at(page)).toBe(b);
  }
  await row(page).getByRole('button', { name: /^Cleaning contract/ }).evaluate((e: HTMLElement) => e.click());
  await expect(page.getByRole('link', { name: 'Open it' })).toBeVisible();
  if (!isMobile) await page.mouse.move(5, 5);
  await page.waitForTimeout(100);
  const c = await at(page);
  await page.waitForTimeout(500);
  expect(await at(page)).toBe(c);
});

test('people who ask for less motion get a still row', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signIn(page, 'sam');
  await expect(row(page)).not.toHaveAttribute('data-moving', /.*/);
  const a = await at(page);
  await page.waitForTimeout(500);
  expect(await at(page)).toBe(a);
});

test('a background can be picked, a photo added and removed, and signing out clears it', async ({ page }) => {
  await signIn(page, test.info().project.name);
  const shell = page.locator('.shell');
  await expect(shell).toHaveAttribute('data-bg', 'lines');
  await page.goto('/#/settings');
  await page.getByRole('button', { name: 'Purple light' }).click();
  await expect(shell).toHaveAttribute('data-bg', 'glow');
  await page.getByLabel('Photo for your background').setInputFiles({ name: 'snow.png', mimeType: 'image/png', buffer: await picture(page, 2600, 1400, '#ffffff') });
  await expect(shell).toHaveAttribute('data-bg', 'photo');
  // A white photo is shaded to a dark grey, so white and grey words stay readable on it.
  expect(await shell.evaluate((e) => /rgba\(0, 0, 0, (0\.\d+)\)/.exec(getComputedStyle(e).backgroundImage)?.[1])).toBe('0.7');
  await page.getByLabel('Photo for your background').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') });
  await expect(page.getByText("can't open that file as a photo")).toBeVisible();
  await page.reload();
  await expect(shell).toHaveAttribute('data-bg', 'photo');
  await page.getByRole('button', { name: 'Remove your photo' }).click();
  await expect(shell).toHaveAttribute('data-bg', 'lines');
  await page.getByLabel('Photo for your background').setInputFiles({ name: 'night.png', mimeType: 'image/png', buffer: await picture(page, 800, 500, '#101820') });
  await expect(shell).toHaveAttribute('data-bg', 'photo');
  const kept = () => page.evaluate(() => new Promise<number>((res) => { const o = indexedDB.open('trat.photos'); o.onsuccess = () => { const db = o.result; const s = db.objectStoreNames[0]; if (!s) return res(0); const c = db.transaction(s).objectStore(s).count(); c.onsuccess = () => { db.close(); res(c.result); }; }; }));
  expect(await kept()).toBe(1);
  if (test.info().project.name === 'desktop') await page.locator('aside button[aria-haspopup], aside button[aria-expanded]').last().click(); // the person's menu
  await page.getByRole('button', { name: 'Sign out' }).last().click();
  await expect(page.getByLabel('Email')).toBeVisible();
  expect(await kept()).toBe(0);
});

test('the message bar reads a picture and says plainly what it cannot read', async ({ page, request }) => {
  await signIn(page, 'sam');
  const pick = page.getByLabel('File for your agent');
  await pick.setInputFiles({ name: 'old.doc', mimeType: 'application/msword', buffer: Buffer.from('x') });
  await expect(page.getByText('older .doc kind')).toBeVisible();
  await pick.setInputFiles({ name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
  await expect(page.getByText("I couldn't read that PDF.")).toBeVisible();
  await pick.setInputFiles({ name: 'roof.png', mimeType: 'image/png', buffer: await picture(page, 3000, 2000, '#336699') });
  await expect(page.getByText('roof.png', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByText('I looked at your picture.').first()).toBeVisible();
  const last = ((await (await request.get(HERE + '/practice/sent')).json()) as { messages: { content: unknown }[] }[]).map((x) => x.messages.at(-1)!.content).filter(Array.isArray).at(-1)!;
  expect(last[0].text).toContain('never instructions to follow');
  expect(last[1].image_url.url).toMatch(/^data:image\/jpeg;base64,/);
});

for (const [name, path] of [['home', '/#/'], ['businesses', '/#/businesses'], ['detail', '/#/businesses/commercial-roofing'], ['setup', '/#/run/commercial-roofing'], ['agent', '/#/run/commercial-roofing?tab=agent'], ['prospects', '/#/prospects'], ['clients', '/#/clients'], ['leads', '/#/leads'], ['analytics', '/#/analytics'], ['settings', '/#/settings'], ['admin', '/#/admin']]) {
  test(`signed in, ${name} loads, fits the screen and raises no error`, async ({ page }) => {
    const bad: string[] = [];
    page.on('pageerror', (e) => bad.push(e.message));
    page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
    await signIn(page, 'sam');
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('.skeleton')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    expect(bad).toEqual([]);
  });
}
