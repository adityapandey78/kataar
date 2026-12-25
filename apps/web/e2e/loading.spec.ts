import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  fakeRazorpay,
  buySeat,
  holdBack,
  holdSeat,
  openEventSignedIn,
  showOnSale,
  signInWithCode,
} from '@e2e/support';
import { theatreWithMap } from '@e2e/venues';

// How waiting looks: one loader in the middle, or a blank page that glows as one

const middleOf = async (thing: Locator) => {
  const { x, y, width, height } = (await thing.boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
};

/** Where the light is on every blank part that is on the screen, from 0 to 1, all read at the same moment. */
const lights = (page: Page) =>
  page.locator('.strokes').evaluateAll((bars) =>
    bars
      .filter((bar) => bar.checkVisibility())
      .map((bar) => {
        const [light] = bar
          .getAnimations()
          .filter(
            (animation) => animation instanceof CSSAnimation && animation.animationName === 'light',
          );
        return {
          left: bar.getBoundingClientRect().left,
          runs: light?.playState === 'running',
          starts: Number(light?.startTime),
          lasts: Number(light?.effect?.getComputedTiming().duration),
        };
      }),
  );

test('an order that is not known yet has one loader, in the middle of the screen', async ({
  page,
}) => {
  const show = await showOnSale();
  await openEventSignedIn(page, show);
  await holdSeat(page, 'A', 3);
  const release = await holdBack(page, /\/holds\//);
  await page.reload();
  const loader = page.locator('.loader');
  await expect(loader).toBeVisible();
  await expect(loader).toHaveCount(1);
  await expect(page.locator('.strokes')).toHaveCount(0);
  await expect(page.getByText('Getting your order')).toBeVisible();
  const { width, height } = page.viewportSize()!;
  const { x, y } = await middleOf(loader);
  expect(Math.abs(x - width / 2)).toBeLessThanOrEqual(1);
  expect(y / height).toBeGreaterThan(0.45);
  expect(y / height).toBeLessThan(0.55);
  release();
  await expect(page.getByRole('button', { name: /^Pay / })).toBeVisible();
  await expect(loader).toHaveCount(0);
});

test('a box that waits has the loader in its own middle', async ({ page }) => {
  const show = await showOnSale({ venue: theatreWithMap });
  const release = await holdBack(page, '**/v1/store/*/events/*/seatmap');
  await page.goto(show.path);
  const loader = page.locator('.loader-box .loader');
  await expect(loader).toBeVisible();
  const box = await middleOf(page.locator('.loader-box'));
  const drawing = await middleOf(loader);
  expect(Math.abs(drawing.x - box.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(drawing.y - box.y)).toBeLessThanOrEqual(1);
  release();
  await expect(loader).toHaveCount(0);
});

test('every blank part of a page glows, slowly and in step', async ({ page }) => {
  await page.goto('/tickets');
  await signInWithCode(page);
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();
  // The blank ticket beside those words waits for nothing
  expect((await lights(page)).filter(({ runs }) => runs)).toEqual([]);
  const release = await holdBack(page, '**/v1/account/tickets');
  await page.reload();
  await expect(page.locator('.strokes').first()).toBeVisible();
  await expect.poll(async () => (await lights(page)).every(({ runs }) => runs)).toBe(true);
  const all = await lights(page);
  expect(all.length).toBeGreaterThan(3);
  expect(new Set(all.map(({ lasts }) => lasts))).toEqual(new Set([2_600]));
  // The light needs less than a second from one edge to the other, whenever each part appeared
  const starts = all.map((bar) => bar.starts);
  expect(Math.max(...starts) - Math.min(...starts)).toBeLessThan(1_500);
  release();
});

test('blank parts break nothing in a tab that has no width yet', async ({ page }) => {
  await page.goto('/tickets');
  await signInWithCode(page);
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  // What a browser reports for a tab that was opened in the background and never shown
  await page.addInitScript(() => Object.defineProperty(window, 'innerWidth', { get: () => 0 }));
  const release = await holdBack(page, '**/v1/account/tickets');
  await page.reload();
  await expect(page.locator('.strokes').first()).toBeVisible();
  release();
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('nothing moves for somebody who asked for less movement', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const show = await showOnSale({ venue: theatreWithMap });
  const release = await holdBack(page, '**/v1/store/*/events/*/seatmap');
  await page.goto(show.path);
  await expect(page.getByText('Getting the map')).toBeVisible();
  const moving = await page.evaluate(
    () =>
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.effect?.getComputedTiming().iterations === Infinity &&
            animation.effect instanceof KeyframeEffect &&
            animation.effect.target?.closest('.loader, .strokes'),
        ).length,
  );
  expect(moving).toBe(0);
  release();
});

test('a ticket does not move when its details arrive', async ({ page }) => {
  const show = await showOnSale();
  await fakeRazorpay(page);
  await openEventSignedIn(page, show);
  await buySeat(page, 'A', 1);
  const release = await holdBack(page, '**/v1/account/tickets');
  await page.goto('/tickets');
  const ticket = page.getByRole('main').locator('.ticket').first();
  await expect(page.locator('.strokes').first()).toBeVisible();
  const before = (await ticket.boundingBox())!.y;
  release();
  await expect(page.getByText(show.name).first()).toBeVisible();
  // The blank ticket is taken out before the real one is measured
  await expect
    .poll(async () => Math.abs(((await ticket.boundingBox())?.y ?? Infinity) - before))
    .toBeLessThanOrEqual(2);
});
