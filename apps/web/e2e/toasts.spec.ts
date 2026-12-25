import { expect, type Page, test } from '@playwright/test';
import { holdSeat, openEventSignedIn, showOnSale } from '@e2e/support';

// The slips of paper that say how something went

const slip = (page: Page) => page.locator('.toast');
const stub = (page: Page) => page.locator('.toast-left');

test('a message shows its time, waits while somebody reads it, and goes by itself', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a finger does not rest on anything');
  const show = await showOnSale();
  await openEventSignedIn(page, show);
  await holdSeat(page, 'A', 1);
  await expect(slip(page)).toContainText(/^1 ticket held for you until \d+:\d\d [ap]m/);
  await slip(page).hover();
  const clock = page.locator('.toast-clock');
  await expect(clock).toHaveCSS('animation-play-state', 'paused');
  await page.mouse.move(0, 0);
  await expect(clock).toHaveCSS('animation-play-state', 'running');
  await clock.evaluate((line) => line.getAnimations().forEach((animation) => animation.finish()));
  await expect(slip(page)).toHaveCount(0);
  await expect(stub(page)).toHaveCount(0);
});

test('what failed leaves its stub, which gives the words back until they are closed', async ({
  page,
}) => {
  const show = await showOnSale();
  await openEventSignedIn(page, show);
  await holdSeat(page, 'A', 2);
  await page.route('https://checkout.razorpay.com/v1/checkout.js', (route) => route.abort());
  await page.getByRole('button', { name: /^Pay / }).click();
  const words = 'The payment did not open. Nothing was charged.';
  await expect(slip(page)).toContainText(words);
  await page
    .locator('.toast-clock')
    .evaluate((line) => line.getAnimations().forEach((animation) => animation.finish()));
  await expect(slip(page)).toHaveCount(0);
  await stub(page).click();
  await expect(slip(page)).toContainText(words);
  await page.getByRole('button', { name: 'Close this message' }).click();
  await expect(slip(page)).toHaveCount(0);
  await expect(stub(page)).toHaveCount(0);
});
