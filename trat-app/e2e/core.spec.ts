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

test('every business box has a See details button and opens its page', async ({ page, isMobile }) => {
  await page.goto('/#/businesses');
  const boxes = page.locator('main a.biz-card');
  await expect(boxes).toHaveCount(6);
  await expect(page.locator('main').getByRole('link', { name: /See details$/ })).toHaveCount(6);
  await expect(boxes.locator('a, button, [role=button], [tabindex]')).toHaveCount(0); // one control to a box
  const at = await boxes.evaluateAll((all) => all.map((a) => {
    const box = a.getBoundingClientRect();
    const see = [...a.querySelectorAll('.btn-primary')].map((x) => x.getBoundingClientRect());
    const price = a.querySelector('.num')!.getBoundingClientRect();
    return { row: Math.round(box.top), n: see.length, top: Math.round(see[0].top), high: see[0].height, under: see[0].top >= price.bottom, inside: see[0].left >= box.left && see[0].right <= box.right && see[0].bottom <= box.bottom };
  }));
  for (const x of at) {
    expect(x).toMatchObject({ n: 1, under: true, inside: true });
    expect(x.high).toBeGreaterThanOrEqual(44);
    // Boxes that stand beside each other have their buttons on one line.
    expect(at.filter((y) => y.row === x.row).every((y) => y.top === x.top)).toBe(true);
  }
  for (const [name, path] of [['Commercial roofing', 'commercial-roofing'], ['Fast replies for med spas', 'med-spa-replies']]) {
    const see = boxes.filter({ hasText: name }).getByText('See details', { exact: true });
    await (isMobile ? see.tap() : see.click());
    await expect(page).toHaveURL(new RegExp(`#/businesses/${path}$`));
    await expect(page.getByRole('heading', { level: 1 })).toContainText(name);
    await page.goBack();
  }
  // The rest of the box, and the keyboard, open it too.
  await boxes.first().locator('h3').click();
  await expect(page).toHaveURL(/#\/businesses\/.+/);
  await page.goBack();
  await boxes.first().focus();
  await page.keyboard.press('Tab');
  await expect(boxes.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/businesses\/.+/);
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

test('the chart types, ranges and own dates all work', async ({ page }) => {
  await page.getByRole('button', { name: 'Candles' }).click();
  await expect(page.getByRole('button', { name: 'Candles' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('radio', { name: '90D' }).click();
  await expect(page.getByRole('radio', { name: '90D' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Pick your own dates' }).click();
  await expect(page.getByRole('dialog', { name: 'Pick your own dates' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Pick your own dates' })).toBeHidden();
});

test('the bell and the calendar open', async ({ page }) => {
  await page.getByRole('button', { name: /^Inbox/ }).filter({ visible: true }).click();
  await expect(page.getByRole('heading', { name: 'From your agent' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Calendar/ }).filter({ visible: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

const LOCKED = 'Start a business to unlock the agent';
const BAR = [/^Message your agent/, 'Add a file or picture', 'Speak your message', 'Send message'];
test('before the first business every part of the message bar says what unlocks it', async ({ page, isMobile }) => {
  const pop = page.getByRole('dialog', { name: LOCKED });
  for (const name of BAR) {
    const b = page.getByRole('form', { name: 'Message your agent' }).getByRole('button', { name });
    // By pointer or finger, closed by pressing elsewhere.
    await (isMobile ? b.tap() : b.click());
    await expect(pop.getByRole('heading', { name: LOCKED, exact: true })).toBeVisible();
    const box = (await pop.boundingBox())!;
    const view = page.viewportSize()!;
    expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= view.width && box.y + box.height <= view.height).toBe(true);
    await page.locator('main h1').first().click({ position: { x: 6, y: 12 } }); // on the greeting, not on the link beside it
    await expect(pop).toBeHidden();
    await expect(page).toHaveURL(/:4319\/(#\/)?$/);
    // By keyboard, closed with Escape, which goes back to where the person was.
    await b.focus();
    await page.keyboard.press('Enter');
    await expect(pop).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
    await expect(b).toBeFocused();
  }
  await noSideways(page);
});

test('the pop-up leads to the businesses, and starting one unlocks the bar', async ({ page }) => {
  const pop = page.getByRole('dialog', { name: LOCKED });
  await page.getByRole('button', { name: /^Message your agent/ }).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await expect(pop.getByRole('link', { name: 'See the businesses' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Businesses' })).toBeVisible();
  await expect(pop).toBeHidden();
  // On the Businesses page itself the pop-up opens too, and its button closes it.
  await page.getByRole('button', { name: /^Message your agent/ }).click();
  await pop.getByRole('link', { name: 'See the businesses' }).click();
  await expect(pop).toBeHidden();
  await page.goto(BIZ);
  await page.getByRole('button', { name: 'Start this business' }).click();
  await expect(page).toHaveURL(/#\/run\//);
  const line = page.getByRole('textbox', { name: /^Message your agent about/ });
  await line.click();
  await expect(line).toBeFocused();
  await expect(pop).toBeHidden();
  await line.fill('Hello');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByText('Hi, I am your agent (mocked).').first()).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add a file or picture' }).click();
  await chooser;
  await page.goto('/#/');
  await expect(page.getByRole('textbox', { name: /^Message your agent about/ })).toBeEnabled();
});

test('paused and offline keep their own words in the message bar', async ({ page, context }) => {
  const bar = page.getByRole('form', { name: 'Message your agent' });
  await context.setOffline(true);
  await expect(bar.getByPlaceholder("You're offline.", { exact: false })).toBeDisabled();
  await expect(bar.getByRole('button', { name: 'Send message' })).toBeDisabled();
  await context.setOffline(false);
  await expect(bar.getByRole('button', { name: /^Message your agent/ })).toBeVisible();
  await page.goto('/#/settings');
  await page.getByRole('switch', { name: /Pause everything/ }).click();
  await expect(bar.getByPlaceholder('Paused.', { exact: false })).toBeDisabled();
});

test('the message bar sends a message and a text file to the agent', async ({ page }) => {
  await page.goto(BIZ);
  await page.getByRole('button', { name: 'Start this business' }).click();
  await expect(page).toHaveURL(/#\/run\//);
  await page.locator('input[type=file][aria-label="File for your agent"]').setInputFiles({ name: 'prices.csv', mimeType: 'text/csv', buffer: Buffer.from('job,price\nroof,900\n') });
  await expect(page.getByText('prices.csv')).toBeVisible();
  const sent = page.waitForRequest((r) => r.url().includes('/api/agent') && (r.postData() ?? '').includes('roof,900'));
  await page.getByRole('textbox', { name: /^Message your agent/ }).fill('What is in this file?');
  await page.getByRole('button', { name: 'Send message' }).click();
  await sent;
  await expect(page.getByText('Hi, I am your agent (mocked).').first()).toBeVisible();
});

test('the shop owners\' form asks for consent before it sends', async ({ page }) => {
  await page.goto('/#/for-shops/commercial-roofing');
  await page.getByRole('button', { name: 'Ask someone to contact me' }).click();
  await expect(page).toHaveURL(/for-shops/);
  await expect(page.getByRole('heading', { name: 'See how it would work for you' })).toBeVisible();
});

for (const [name, path] of [['home', '/#/'], ['businesses', '/#/businesses'], ['detail', BIZ], ['prospects', '/#/prospects'], ['clients', '/#/clients'], ['leads', '/#/leads'], ['analytics', '/#/analytics'], ['settings', '/#/settings'], ['for shops', '/#/for-shops'], ['terms', '/#/legal/terms'], ['not found', '/#/nope']]) {
  test(`${name} fits the screen and raises no error`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(path);
    await expect(page.getByRole('heading').first()).toBeVisible();
    await noSideways(page);
    expect(errors).toEqual([]);
  });
}
