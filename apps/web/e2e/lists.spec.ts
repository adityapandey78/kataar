import { expect, type Locator, type Page, test } from '@playwright/test';
import { popupOpened, showOnSale, signInWithCode } from '@e2e/support';

// Where lists and menus open: under their control, and on a phone as a sheet from below

const edges = async (thing: Locator) => {
  const { x, y, width, height } = (await thing.boundingBox())!;
  return { left: Math.round(x), top: Math.round(y), right: Math.round(x + width), bottom: Math.round(y + height) };
};
const panel = (page: Page) => page.locator('.drop:popover-open .drop-panel');

test('a list opens under its control, also when there is too little room for it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a sheet there');
  await showOnSale();
  await page.setViewportSize({ width: 1280, height: 420 });
  await page.goto('/explore', { waitUntil: 'networkidle' });
  const control = page.getByRole('combobox', { name: 'When' });
  await control.click();
  await popupOpened(page);
  await expect.poll(async () => (await edges(panel(page))).bottom).toBeLessThanOrEqual(420);
  const list = await edges(panel(page));
  expect(list.top).toBeGreaterThanOrEqual((await edges(control)).bottom);
  expect(list.bottom - list.top).toBeGreaterThanOrEqual(4 * 40);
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
    for (const control of [page.getByRole('combobox', { name: 'When' }), page.getByRole('button', { name: 'Account' })]) {
      await control.click();
      await popupOpened(page);
      await expect.poll(async () => edges(panel(page))).toMatchObject({ left: 0, right: size.width, bottom: size.height });
      expect((await edges(panel(page))).top).toBeGreaterThan(0);
      await page.keyboard.press('Escape');
      await expect(panel(page)).toHaveCount(0);
    }
  });
}
