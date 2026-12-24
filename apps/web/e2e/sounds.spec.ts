import { expect, type Page, test } from '@playwright/test';
import { holdBack, fakeRazorpay, holdSeat, openEventSignedIn, showOnSale } from '@e2e/support';

const sounds = (page: Page) => page.getByRole('switch', { name: 'Sounds' });
/** Tones since the page was loaded. */
const heard = (page: Page) => page.evaluate(() => Number(document.documentElement.dataset.tones ?? 0));

/** Returns how many tones the seat itself made, without those of the buttons around it. */
async function chooseSeat(page: Page, number: number): Promise<number> {
  await page.getByRole('button', { name: 'Pick seats in Stalls' }).click();
  const seat = page.getByRole('gridcell', { name: `Row A, seat ${number}`, exact: true });
  const before = await heard(page);
  await seat.click();
  await expect(seat).toHaveAttribute('aria-selected', 'true');
  const tones = (await heard(page)) - before;
  await page.getByRole('button', { name: 'Done' }).click();
  return tones;
}

test('what a buyer presses can be heard, unless the switch is off, which the device remembers', async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    const { start } = OscillatorNode.prototype;
    OscillatorNode.prototype.start = function (when) {
      const { dataset } = document.documentElement;
      dataset.tones = String(Number(dataset.tones ?? 0) + 1);
      start.call(this, when);
    };
  });
  const show = await showOnSale();
  await page.goto('/explore');
  // A phone that is set to silent may click all the same, so there it waits to be asked for
  await expect(sounds(page)).toBeChecked({ checked: !isMobile });
  await sounds(page).uncheck();
  await page.reload();
  await expect(sounds(page)).not.toBeChecked();
  await sounds(page).check();
  await expect.poll(() => heard(page)).toBeGreaterThan(0);

  await openEventSignedIn(page, show);
  await chooseSeat(page, 1); // the first press after loading opens the sound output, and may be silent
  expect(await chooseSeat(page, 2)).toBeGreaterThan(0);

  await page.getByRole('button', { name: /^Account, / }).click();
  await expect(sounds(page)).toBeChecked();
  await sounds(page).uncheck();
  await page.keyboard.press('Escape');
  expect(await chooseSeat(page, 3)).toBe(0);

  await page.getByRole('button', { name: /^Account, / }).click();
  await sounds(page).check();
  await page.keyboard.press('Escape');
  // A button that is busy at once was still pressed, also by a finger
  await page.route('**/holds', () => {});
  const hold = page.getByRole('button', { name: 'Hold 3 tickets' });
  const before = await heard(page);
  await (isMobile ? hold.tap() : hold.click());
  await expect.poll(() => heard(page)).toBeGreaterThan(before);
});

test('nothing sounds while a payment window is open or an entry code shows', async ({ page }) => {
  const quiet = page.locator('[data-quiet]');
  await fakeRazorpay(page);
  await openEventSignedIn(page, await showOnSale());
  await holdSeat(page, 'A', 1);
  const pay = page.getByRole('button', { name: /^Pay / });
  await expect(pay).toBeVisible();
  await expect(quiet).toHaveCount(0);
  const open = await holdBack(page, 'https://checkout.razorpay.com/v1/checkout.js');
  await pay.click();
  await expect(quiet).toHaveCount(1);
  open();
  const showTicket = page.getByRole('link', { name: 'Show ticket' });
  await expect(showTicket).toHaveAttribute('href', /\/tickets\/./); // before that it leads to all of them
  await showTicket.click();
  await expect(page.getByRole('img', { name: 'Entry code' })).toBeVisible();
  await expect(quiet).toHaveCount(1);
});
