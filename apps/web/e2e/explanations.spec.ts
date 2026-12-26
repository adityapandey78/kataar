import { expect, type Locator, test } from '@playwright/test';
import {
  buySeat,
  fakeRazorpay,
  openDashboard,
  openEventSignedIn,
  createShowOnSale,
} from '@e2e/support';
import { theatreWithMap } from '@e2e/venues';

/** The arrow's tip is at the middle of what it should point at, 2px away. The browser may round either box by a half. */
const expectArrowAt = async (note: Locator, thing: Locator): Promise<void> => {
  await expect(note).toHaveCSS('opacity', '1');
  const [box, at] = [(await note.boundingBox())!, (await thing.boundingBox())!];
  const arrow = await note.evaluate((element) => {
    // Our own notes draw their arrow, the library's stand has one
    const tip = element.querySelector('.note-tip');
    if (tip) {
      const [own, around] = [tip.getBoundingClientRect(), element.getBoundingClientRect()];
      return { left: own.x + own.width / 2 - around.x, top: own.y - around.y, height: own.height };
    }
    const { left, height, top } = getComputedStyle(element, '::after');
    return { left: parseFloat(left), top: parseFloat(top), height: parseFloat(height) };
  });
  const isBelow = arrow.top < 0;
  const tip = box.y + arrow.top + (isBelow ? 0 : arrow.height);
  expect(Math.abs(box.x + arrow.left - (at.x + at.width / 2))).toBeLessThan(1);
  const gap = isBelow ? tip - (at.y + at.height) : at.y - tip;
  expect(gap).toBeGreaterThan(1);
  expect(gap).toBeLessThan(3);
};

test('a button that is only a picture has its name beside it, for a mouse and for the keyboard', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a finger does not rest on anything');
  const show = await createShowOnSale({ venue: theatreWithMap });
  await page.goto(show.path);
  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  const name = page.locator('.note:popover-open');
  await zoomIn.hover();
  await expect(name).toHaveText('Zoom in');
  await expectArrowAt(name, zoomIn);
  await page.mouse.move(0, 0);
  await expect(name).toHaveCount(0);
  await zoomIn.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(name).toHaveText('Zoom in');
  await page.keyboard.press('Escape');
  await expect(name).toHaveCount(0);
  await expect(zoomIn).toBeFocused();
});

test('a word that needs a sentence has it one press away, on a phone too', async ({
  page,
  browser,
}) => {
  const show = await createShowOnSale();
  const buyer = await browser.newPage();
  await fakeRazorpay(buyer);
  await openEventSignedIn(buyer, show);
  await buySeat(buyer, 'A', 5);
  await openDashboard(page, show, '/orders');
  await page
    .getByRole('main')
    .getByRole('link', { name: /₹2,500/ })
    .click();
  const question = page.getByRole('button', { name: "What is Kataar's fee?" });
  await question.click();
  const help = page.locator('.help-note');
  await expect(help).toContainText('What Kataar charges on each paid ticket.');
  await expect(help).toBeInViewport({ ratio: 1 });
  // On a phone the edge of the screen pushes the note aside, and the arrow has to stay
  await expectArrowAt(help, question.locator('svg'));
  await page.keyboard.press('Escape');
  await expect(help).toHaveCount(0);
});
