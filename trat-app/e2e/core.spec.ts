// The core journey from the brief, with the AI mocked. Nothing here reaches a real AI or platform.
import { expect, test, type Page } from '@playwright/test';

const BIZ = '/#/businesses/missed-call-recovery';
const MOCK_REPLY = 'Hi, I am your agent (mocked).\n<<<DRAFT: Sample issue>>>\nHello readers, this is a sample issue.\n<<<END>>>\nNext, tell me your niche.';

/** Mocks the agent endpoint and records every request body. */
async function mockAgent(page: Page) {
  const bodies: any[] = [];
  await page.route('**/api/agent', async (route) => {
    bodies.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ reply: MOCK_REPLY, actions: [] }) });
  });
  return bodies;
}

const chatInput = (page: Page) => page.getByRole('textbox', { name: 'Message your agent' });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

test('start a business, see the agent reply and a saved draft', async ({ page }) => {
  const bodies = await mockAgent(page);
  await page.goto(BIZ);
  await page.getByRole('button', { name: 'Start business' }).click();
  await expect(page).toHaveURL(/#\/run\//);
  await expect(page.getByText('Hi, I am your agent (mocked).')).toBeVisible();
  await expect(page.getByText('Sample issue')).toBeVisible();
  expect(bodies.length).toBe(1);
  expect(bodies[0].instanceId).toBeTruthy();
});

test('chat: a message goes to the agent and the reply shows', async ({ page }) => {
  const bodies = await mockAgent(page);
  await page.goto(BIZ);
  await page.getByRole('button', { name: 'Start business' }).click();
  await expect(page.getByText('Hi, I am your agent (mocked).')).toBeVisible();
  await chatInput(page).fill('Write a welcome email');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByRole('log').first().getByText('Write a welcome email')).toBeVisible();
  await expect.poll(() => bodies.length).toBe(2);
  expect(bodies[1].message).toBe('Write a welcome email');
});

test('a pasted secret is refused and never sent', async ({ page }) => {
  const bodies = await mockAgent(page);
  await page.goto(BIZ);
  await page.getByRole('button', { name: 'Start business' }).click();
  await expect(page.getByText('Hi, I am your agent (mocked).')).toBeVisible();
  const secret = 'sk_live_' + 'a'.repeat(40);
  await chatInput(page).fill(`here is my key ${secret}`);
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByText("Please don't put passwords, card numbers or API tokens in this chat").first()).toBeVisible();
  expect(bodies.length).toBe(1);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(secret);
});

test('the chat and drafts survive a reload', async ({ page }) => {
  await mockAgent(page);
  await page.goto(BIZ);
  await page.getByRole('button', { name: 'Start business' }).click();
  await expect(page.getByText('Hi, I am your agent (mocked).')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Hi, I am your agent (mocked).')).toBeVisible();
  await expect(page.getByText('Sample issue')).toBeVisible();
});

test('three businesses at most: the start button turns gray at the cap', async ({ page }) => {
  await mockAgent(page);
  for (let i = 0; i < 3; i++) {
    await page.goto(BIZ);
    await page.getByRole('button', { name: i === 0 ? 'Start business' : 'Start another copy' }).click();
    await expect(page).toHaveURL(/#\/run\//);
  }
  await page.goto(BIZ);
  await expect(page.getByText('3 of 3 businesses in use')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start another copy' })).toBeDisabled();
  await expect(page.getByText("You're running 3 of 3 businesses. Remove one to start another.")).toBeVisible();
});

test('pause everything turns the AI off and the chat bar says why', async ({ page }) => {
  const bodies = await mockAgent(page);
  await page.goto(BIZ);
  await page.getByRole('button', { name: 'Start business' }).click();
  await expect(page.getByText('Hi, I am your agent (mocked).')).toBeVisible();
  await page.goto('/#/settings');
  await page.getByRole('switch', { name: 'Pause everything' }).click();
  await expect(page.getByText('Everything is paused, so the AI is off')).toBeVisible();
  await expect(chatInput(page)).toBeDisabled();
  expect(bodies.length).toBe(1);
});

test('offline: a banner shows and nothing is sent', async ({ page, context }) => {
  const bodies = await mockAgent(page);
  await page.goto(BIZ);
  await page.getByRole('button', { name: 'Start business' }).click();
  await expect(page.getByText('Hi, I am your agent (mocked).')).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText("You're offline.")).toBeVisible();
  await expect(chatInput(page)).toBeDisabled();
  await context.setOffline(false);
  await expect(page.getByText("You're offline.")).toBeHidden();
  expect(bodies.length).toBe(1);
});

test('the chat bar never covers the start button', async ({ page }) => {
  await mockAgent(page);
  await page.goto(BIZ);
  const start = page.getByRole('button', { name: 'Start business' });
  await start.scrollIntoViewIfNeeded();
  const a = await start.boundingBox();
  const bar = await chatInput(page).locator('xpath=ancestor::form').boundingBox();
  expect(a && bar).toBeTruthy();
  expect(a!.y + a!.height).toBeLessThanOrEqual(bar!.y);
  await start.click();
  await expect(page).toHaveURL(/#\/run\//);
});

test('settings: theme switch, legal links, export and delete', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByRole('button', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Dark' }).click();
  await expect(page.getByRole('link', { name: /Privacy/ }).first()).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export my data (JSON)' }).click();
  expect((await download).suggestedFilename()).toMatch(/^trat-export-.*\.json$/);
  await page.getByRole('button', { name: 'Delete my data on this device' }).click();
  const yes = page.getByRole('button', { name: 'Yes, delete' });
  await expect(yes).toBeDisabled();
  await page.getByRole('textbox', { name: 'Type DELETE to confirm' }).fill('DELETE');
  await yes.click();
  await expect(page.getByText('The data on this device was deleted.')).toBeVisible();
});

test('screenshots at this width', async ({ page }, info) => {
  await mockAgent(page);
  await page.goto(BIZ);
  await page.getByRole('button', { name: 'Start business' }).click();
  await expect(page.getByText('Hi, I am your agent (mocked).')).toBeVisible();
  await page.screenshot({ path: `e2e/screenshots/run-${info.project.name}.png`, fullPage: false });
  await page.goto('/#/settings');
  await page.screenshot({ path: `e2e/screenshots/settings-${info.project.name}.png`, fullPage: false });
});

test('shops: add a shop, fill its setup and run the text-back test (mocked)', async ({ page }) => {
  await mockAgent(page);
  await page.goto(BIZ);
  await page.getByRole('button', { name: 'Start business' }).click();
  await page.goto('/#/shops');
  await page.getByLabel('Shop name').first().fill('Acme Heating');
  await page.getByRole('button', { name: 'Add shop' }).click();
  await page.getByRole('button', { name: /Acme Heating/ }).click();
  await expect(page.getByRole('heading', { name: 'Text-back test' })).toBeVisible();
  await page.route('**/api/agent', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ reply: 'What is your address?', alert: { urgent: false, summary: 'AC out' } }) }));
  await page.getByRole('textbox', { name: 'Text as the caller' }).fill('My AC died');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('What is your address?')).toBeVisible();
  await expect(page.getByText(/Owner alert: AC out/)).toBeVisible();
});

test('the For shops page is public and refuses a request without consent', async ({ page }) => {
  await page.goto('/#/for-shops');
  await expect(page.getByRole('heading', { name: /Missed a call/ })).toBeVisible();
  await page.getByRole('button', { name: 'Ask for a demo' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
});
