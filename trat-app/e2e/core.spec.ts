// The main pages in a real browser, with the server mocked and sign-in off. Nothing here reaches a real AI, inbox or Stripe.
import { expect, test, type Page } from '@playwright/test';

const BIZ = '/#/businesses/commercial-roofing';
async function mockServer(page: Page) {
  const calls: string[] = [];
  await page.route('**/api/**', async (route) => {
    calls.push(new URL(route.request().url()).pathname);
    const agent = route.request().url().includes('/api/agent');
    await route.fulfill({ status: agent ? 200 : 503, contentType: 'application/json', body: JSON.stringify(agent ? { reply: 'Hi, I am your agent (mocked).', actions: [] } : { error: 'not_configured' }) });
  });
  return calls;
}
const noSideways = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

test.beforeEach(async ({ page }) => {
  await mockServer(page);
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('home before the first business offers one thing to do', async ({ page }) => {
  await page.getByRole('link', { name: 'Choose a business' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Businesses' })).toBeVisible();
});

test('a business page says what it costs and starts it', async ({ page }) => {
  await page.goto(BIZ);
  await expect(page.getByText('$60', { exact: true })).toBeVisible();
  await expect(page.getByText('No income is promised.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Start this business' }).click();
  await expect(page).toHaveURL(/#\/run\//);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Commercial roofing');
});

test('med spa cannot be started before the legal review', async ({ page }) => {
  await page.goto('/#/businesses/med-spa-replies');
  await expect(page.getByRole('button', { name: 'Waiting for legal review' })).toBeDisabled();
});

test('colors switch and stay', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByText('Dark', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('the shop owners\' form asks for consent before it sends', async ({ page }) => {
  await page.goto('/#/for-shops/commercial-roofing');
  await page.getByRole('button', { name: 'Ask someone to contact me' }).click();
  await expect(page).toHaveURL(/for-shops/);
  await expect(page.getByRole('heading', { name: 'See how it would work for you' })).toBeVisible();
});

for (const [name, path] of [['home', '/#/'], ['businesses', '/#/businesses'], ['detail', BIZ], ['prospects', '/#/prospects'], ['clients', '/#/clients'], ['leads', '/#/leads'], ['settings', '/#/settings'], ['for shops', '/#/for-shops'], ['terms', '/#/legal/terms'], ['not found', '/#/nope']]) {
  test(`${name} fits the screen and raises no error`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(path);
    await expect(page.getByRole('heading').first()).toBeVisible();
    await noSideways(page);
    expect(errors).toEqual([]);
  });
}
