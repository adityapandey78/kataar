import { expect, type Page, test } from '@playwright/test';
import { openDashboard, showOnSale } from '@e2e/support';

// Copying the link of an event: the button says that it worked, and hands over the link when it did not

const button = (page: Page) => page.getByRole('button', { name: /^Copy link/ });

const openShow = async (page: Page) => {
  const show = await showOnSale();
  await openDashboard(page, show, `/shows/${show.eventId}`);
  await expect(button(page)).toBeVisible();
  return show;
};

const width = async (page: Page) => (await button(page).boundingBox())!.width;

test('a copied link is said on the button, for its full time after every press, and nothing moves', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { slug, eventId } = await openShow(page);
  const before = await width(page);
  // The clock stands still between our steps, or a slow machine uses up the time
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await button(page).click();
  await expect(button(page).getByText('Copied', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
    new RegExp(`/${slug}/events/${eventId}$`),
  );
  expect(await width(page)).toBe(before);

  await page.clock.runFor(1_500);
  // The second press has been heard when its tick is a new one
  const tick = button(page).locator('svg');
  await tick.evaluate((first) => first.setAttribute('data-first', ''));
  await button(page).click();
  await expect(tick).not.toHaveAttribute('data-first');
  await page.clock.runFor(1_500);
  await expect(button(page).getByText('Copied', { exact: true })).toBeVisible();
  await page.clock.runFor(1_000);
  await expect(button(page).getByText('Copy link', { exact: true })).toBeVisible();
});

test('without a clipboard, as on an address without https, the link is there to copy by hand', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', { value: undefined }),
  );
  const { slug, eventId } = await openShow(page);
  const before = await width(page);
  await button(page).click();
  await expect(button(page).getByText('Not copied', { exact: true })).toBeVisible();
  expect(await width(page)).toBe(before);
  const link = page.getByRole('textbox', { name: 'Copy it from here' });
  await expect(link).toBeFocused();
  expect(await page.evaluate(() => getSelection()?.toString())).toMatch(
    new RegExp(`/${slug}/events/${eventId}$`),
  );

  await page.keyboard.press('Escape');
  await expect(link).toBeHidden();
  await expect(button(page)).toBeFocused();
  await expect(button(page).getByText('Copy link', { exact: true })).toBeVisible();
});
