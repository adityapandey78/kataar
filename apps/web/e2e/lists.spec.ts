import { expect, type Locator, type Page, test } from '@playwright/test';
import { listNamed, openDashboard, popupOpened, showOnSale, signInWithCode } from '@e2e/support';

// Where lists and menus open: under their control, and on a phone as a sheet from below

const edges = async (thing: Locator) => {
  const { x, y, width, height } = (await thing.boundingBox())!;
  return { left: Math.round(x), top: Math.round(y), right: Math.round(x + width), bottom: Math.round(y + height) };
};
const panel = (page: Page) => page.locator('.drop');

test('a list opens under its control, also when there is too little room for it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a sheet there');
  await showOnSale();
  await page.setViewportSize({ width: 1280, height: 420 });
  await page.goto('/explore', { waitUntil: 'networkidle' });
  const control = listNamed(page, 'When');
  await control.click();
  await popupOpened(page);
  await expect.poll(async () => (await edges(panel(page))).bottom).toBeLessThanOrEqual(420);
  const list = await edges(panel(page));
  expect(list.top).toBeGreaterThanOrEqual((await edges(control)).bottom);
  expect(list.bottom - list.top).toBeGreaterThanOrEqual(4 * 40);
});

test('the page moves up for a calendar that does not fit under its control', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a sheet there');
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDashboard(page, await showOnSale(), '/shows/new');
  await page.getByRole('button', { name: /^Date/ }).click();
  await popupOpened(page);
  // Whole, and not made shorter with a scrollbar
  await expect(page.getByRole('grid')).toBeInViewport({ ratio: 1 });
  expect(await panel(page).evaluate((calendar) => calendar.scrollHeight - calendar.clientHeight)).toBe(0);
});

for (const [name, size] of [
  ['upright', { width: 390, height: 844 }],
  ['on its side', { width: 844, height: 390 }],
] as const) {
  test(`on a phone ${name} lists and the account menu are sheets from below`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'they hang under their control there');
    await page.setViewportSize(size);
    await page.goto('/sign-in');
    await signInWithCode(page);
    await page.waitForURL('/explore');
    for (const control of [listNamed(page, 'When'), page.getByRole('button', { name: 'Account' })]) {
      await control.click();
      await popupOpened(page);
      await expect.poll(async () => edges(panel(page))).toMatchObject({ left: 0, right: size.width, bottom: size.height });
      expect((await edges(panel(page))).top).toBeGreaterThan(0);
      await page.keyboard.press('Escape');
      await expect(panel(page)).toHaveCount(0);
    }
  });
}

test('while a list is open, nothing behind it can be reached, and the keyboard goes back to its control', async ({ page }) => {
  await page.goto('/explore');
  await expect(page.getByText('Loading events')).toHaveCount(0);
  const control = listNamed(page, 'Price');
  await control.focus();
  await page.keyboard.press('Enter');
  await popupOpened(page);
  await expect(page.getByRole('option', { name: 'Any price' })).toBeFocused();
  // `inert`: neither a finger, nor the keyboard, nor a screen reader gets to the page
  await expect(page.locator('[inert] h1')).toBeVisible();
  await expect(page.getByRole('listbox', { name: 'Price' })).toBeVisible();
  // Letters lead to what begins with them, without a box to type in
  await page.keyboard.type('up to');
  await expect(page.getByRole('option', { name: 'Up to ₹500' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(control).toBeFocused();
  await expect(control).toContainText('Any price');
  await expect(page.locator('[inert] h1')).toHaveCount(0);
});

test('the list of times starts in the evening, or at the time that is chosen', async ({ page }) => {
  await openDashboard(page, await showOnSale(), '/shows/new');
  const control = listNamed(page, 'Start time');
  await control.click();
  await popupOpened(page);
  // Its edge may fall between two pixels
  await expect(page.getByRole('option', { name: '7:00 pm' })).toBeInViewport({ ratio: 0.9 });
  await page.getByRole('searchbox', { name: 'Type a time' }).fill('9.40a');
  await expect(page.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(control).toContainText('9:40 am');

  // The list has no 9:40. On a phone it needs a moment to leave.
  await expect(panel(page)).toHaveCount(0);
  await control.click();
  await popupOpened(page);
  await expect(page.getByRole('option', { name: '7:00 pm' })).toBeInViewport({ ratio: 0.9 });
  await page.getByRole('option', { name: '9:15 am' }).click();
  await expect(panel(page)).toHaveCount(0);
  await control.click();
  await popupOpened(page);
  await expect(page.getByRole('option', { name: '9:15 am' })).toBeInViewport({ ratio: 0.9 });
});
