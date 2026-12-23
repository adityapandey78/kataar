import { expect, type Locator, test } from '@playwright/test';
import { buySeat, fakeRazorpay, openDashboard, openEventSignedIn, showOnSale } from '@e2e/support';
import { theatreWithMap } from '@e2e/venues';

/** How far the arrow's tip is from the middle of what it should point at, and from its nearer edge. */
async function arrowTo(note: Locator, thing: Locator): Promise<{ aside: number; gap: number }> {
  await expect(note).toHaveCSS('opacity', '1');
  const [box, at] = [(await note.boundingBox())!, (await thing.boundingBox())!];
  const arrow = await note.evaluate((element) => {
    const { left, height, top } = getComputedStyle(element, '::after');
    return { left: parseFloat(left), top: parseFloat(top), height: parseFloat(height) };
  });
  const isBelow = arrow.top < 0;
  const tip = box.y + arrow.top + (isBelow ? 0 : arrow.height);
  // Whole pixels, because the browser may round either box by a half
  return { aside: Math.floor(Math.abs(box.x + arrow.left - (at.x + at.width / 2))), gap: Math.floor(isBelow ? tip - (at.y + at.height) : at.y - tip) };
}
const POINTS = { aside: 0, gap: 2 };

test('a button that is only a picture has its name beside it, for a mouse and for the keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a finger does not rest on anything');
  const show = await showOnSale({ venue: theatreWithMap });
  await page.goto(show.path);
  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  const name = page.locator('.note:popover-open');
  await zoomIn.hover();
  await expect(name).toHaveText('Zoom in');
  expect(await arrowTo(name, zoomIn)).toEqual(POINTS);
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

test('a word that needs a sentence has it one press away, on a phone too', async ({ page, browser }) => {
  const show = await showOnSale();
  const buyer = await browser.newPage();
  await fakeRazorpay(buyer);
  await openEventSignedIn(buyer, show);
  await buySeat(buyer, 'A', 5);
  await openDashboard(page, show, '/orders');
  await page.getByRole('main').getByRole('link', { name: /₹2,500/ }).click();
  const question = page.getByRole('button', { name: "What is Kataar's fee?" });
  await question.click();
  const help = page.getByRole('note').filter({ visible: true });
  await expect(help).toContainText('What Kataar charges on each paid ticket.');
  await expect(help).toBeInViewport({ ratio: 1 });
  // On a phone the edge of the screen pushes the note aside, and the arrow has to stay
  expect(await arrowTo(help, question.locator('svg'))).toEqual(POINTS);
  await page.mouse.wheel(0, -40);
  await expect.poll(() => arrowTo(help, question.locator('svg'))).toEqual(POINTS);
  await page.keyboard.press('Escape');
  await expect(help).toHaveCount(0);
});
