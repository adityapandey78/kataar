import { expect, type Page, test } from '@playwright/test';
import { moveFingers, openEventSignedIn, type Show, showOnSale, takeSeats } from '@e2e/support';
import { stadium, theatreWithMap } from '@e2e/venues';

const map = (page: Page) => page.getByRole('img', { name: /Map of the venue/ });

const cursor = (page: Page) => map(page).evaluate((element) => getComputedStyle(element).cursor);

/** Clicks a point of the map, given as shares of its width and height. */
const tapBetween = async (page: Page, x: number, y: number) => {
  const box = (await map(page).boundingBox())!;
  await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
};

/** Waits until two pictures of the map in a row are the same. */
const standsStill = async (page: Page) => {
  let last: Buffer = Buffer.alloc(0);
  await expect(async () => {
    const before = last;
    last = await map(page).screenshot();
    expect(last.equals(before)).toBe(true);
  }).toPass({ intervals: [100] });
};

test('a seat picked on the map can be held', async ({ page }) => {
  const show = await showOnSale({ venue: theatreWithMap });
  await openEventSignedIn(page, show);
  await expect(map(page).locator('canvas')).toBeVisible();
  await expect(page.getByText('Only 20 left')).toBeVisible(); // live data is in

  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  await zoomIn.click();
  await page.getByRole('button', { name: 'Whole venue' }).click();
  await expect(page.getByRole('button', { name: 'Zoom out' })).toBeDisabled();

  await tapBetween(page, 0.52, 0.82); // front rows, just right of the aisle: goes closer first when seats are small
  const hold = page.getByRole('button', { name: 'Hold 1 ticket' });
  await expect(async () => {
    if (!(await hold.isVisible())) {
      await tapBetween(page, 0.52, 0.5);
    }
    await expect(hold).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await expect(page.getByText(/^Stalls [AB]\d+$/)).toBeVisible();
  await hold.click();
  await page.waitForURL('**/checkout/**');
});

test('a stadium opens whole, and a tap where nobody sits leads to seats', async ({ page }) => {
  const show = await showOnSale({ venue: stadium() });
  await page.goto(show.path);
  await expect(map(page).locator('canvas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Whole venue' })).toHaveCount(0);

  await map(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await tapBetween(page, 0.5, 0.52); // the middle of the pitch
  await expect(page.getByRole('button', { name: 'Whole venue' })).toBeVisible();
  await standsStill(page); // a tap on a moving map only stops it
  // The nearest seats are in the middle now
  await tapBetween(page, 0.5, 0.52);
  await expect(page.getByRole('button', { name: 'Hold 1 ticket' })).toBeVisible();
});

test('a venue without positions sells from the list alone', async ({ page }) => {
  const show = await showOnSale();
  await page.goto(show.path);
  await expect(page.getByText('Only 20 left')).toBeVisible();
  await expect(map(page)).toHaveCount(0);
});

test('a seat is picked with a finger before signing in, and stays picked after the finger lifts', async ({
  page,
}, { project }) => {
  test.skip(project.name !== 'phone', 'needs a touch screen');
  const show = await showOnSale({ venue: theatreWithMap });
  await page.goto(show.path);
  await map(page).locator('canvas').waitFor();
  await map(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await standsStill(page);
  const box = (await map(page).boundingBox())!;
  // On a phone's square map, seat 6 of row A is just right of the middle and 0.84 of the way down
  await page.touchscreen.tap(box.x + box.width * 0.54, box.y + box.height * 0.835);
  await page.waitForTimeout(600);
  await expect(page.getByRole('button', { name: 'Hold 1 ticket' })).toBeVisible();
  await expect(page.getByText('Stalls A6', { exact: true })).toBeVisible();
});

test('two fingers zoom the map, one finger scrolls the page past it', async ({ page }, {
  project,
}) => {
  test.skip(project.name !== 'phone', 'needs a touch screen');
  const show = await showOnSale({ venue: theatreWithMap });
  await page.goto(show.path);
  await map(page).locator('canvas').waitFor();
  await expect(page.getByText('Only 20 left')).toBeVisible();
  await map(page).scrollIntoViewIfNeeded();
  const centre = async () => {
    const box = (await map(page).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const swipeUp = async () => {
    const { x, y } = await centre();
    await moveFingers(page, [
      [
        { x, y },
        { x, y: y - 150 },
      ],
    ]);
  };
  const scrolled = () => page.evaluate(() => window.scrollY);

  const before = await scrolled();
  await swipeUp();
  await expect.poll(scrolled).toBeGreaterThan(before);

  await map(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const { x, y } = await centre();
  await moveFingers(page, [
    [
      { x: x - 40, y },
      { x: x - 100, y },
    ],
    [
      { x: x + 40, y },
      { x: x + 100, y },
    ],
  ]);
  await expect(page.getByRole('button', { name: 'Whole venue' })).toBeVisible();
  expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1); // the map zoomed, not the page

  const zoomedAt = await scrolled();
  const zoomed = await map(page).screenshot();
  await swipeUp(); // now it moves the map
  await expect.poll(async () => (await map(page).screenshot()).equals(zoomed)).toBe(false);
  expect(await scrolled()).toBe(zoomedAt);
});

/** Opens a theatre's map and returns how it looks once it has settled. */
const openMap = async (
  page: Page,
): Promise<{ show: Show; looksAs(picture: Buffer): Promise<boolean>; picture: Buffer }> => {
  const show = await showOnSale({ venue: theatreWithMap });
  await page.goto(show.path);
  await map(page).locator('canvas').waitFor();
  await expect(page.getByText('Only 20 left')).toBeVisible();
  await map(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await standsStill(page);
  const picture = await map(page).screenshot();
  return { show, picture, looksAs: async (other) => (await map(page).screenshot()).equals(other) };
};

test('the map comes back after the phone takes its graphics memory', async ({ page }) => {
  const { picture, looksAs } = await openMap(page);
  const canvas = map(page).locator('canvas');
  const handle = await canvas.evaluateHandle((element: HTMLCanvasElement) =>
    element.getContext('webgl2')!.getExtension('WEBGL_lose_context')!,
  );
  await handle.evaluate((context) => context.loseContext());
  await expect.poll(() => looksAs(picture)).toBe(false);
  await handle.evaluate((context) => context.restoreContext());
  await expect.poll(() => looksAs(picture)).toBe(true);
});

test('without WebGL the list still sells', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(
      this: HTMLCanvasElement,
      kind: string,
      ...rest: unknown[]
    ) {
      return kind.includes('webgl') ? null : Reflect.apply(original, this, [kind, ...rest]);
    } as typeof original;
  });
  const show = await showOnSale({ venue: theatreWithMap });
  await page.goto(show.path);
  await expect(page.getByText('Only 20 left')).toBeVisible();
  await expect(map(page)).toHaveCount(0);
});

test('a seat someone else takes changes on the map by itself', async ({ page }, { project }) => {
  test.skip(project.name !== 'desktop', 'needs a mouse to point with');
  const { show } = await openMap(page);
  const box = (await map(page).boundingBox())!;
  const point = async () => {
    await page.mouse.move(box.x + 5, box.y + 5);
    await page.mouse.move(box.x + box.width * 0.52, box.y + box.height * 0.82);
  };
  await point();
  await expect(page.getByText('Stalls, row A, seat 6', { exact: true })).toBeVisible();

  await takeSeats(show, 0, 10);

  await expect(async () => {
    await point();
    await expect(page.getByText('Stalls, row A, seat 6, taken')).toBeVisible({ timeout: 300 });
  }).toPass();
  expect(await cursor(page)).toBe('not-allowed');
});

test('the mouse shows beforehand what a click on the map does', async ({ page }, { project }) => {
  test.skip(project.name !== 'desktop', 'needs a mouse to point with');
  await openMap(page);
  const box = (await map(page).boundingBox())!;
  const pointAt = (x: number, y: number) =>
    page.mouse.move(box.x + box.width * x, box.y + box.height * y);

  await pointAt(0.52, 0.82); // a free seat
  await expect.poll(() => cursor(page)).toBe('pointer');
  await pointAt(0.02, 0.5); // beside the seats
  await expect.poll(() => cursor(page)).toBe('zoom-in');
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByRole('button', { name: 'Whole venue' })).toBeVisible();
  await standsStill(page);

  await pointAt(0.02, 0.51);
  await expect.poll(() => cursor(page)).toBe('grab');
  await page.mouse.down();
  await pointAt(0.2, 0.51);
  await expect.poll(() => cursor(page)).toBe('grabbing');
  await page.mouse.up();
});

test('the page says when seats stop updating by themselves, not while it connects for the first time', async ({
  page,
}) => {
  const show = await showOnSale({ venue: theatreWithMap });
  const answered = Promise.withResolvers<void>();
  let asked = 0;
  await page.route('**/events/*/live', async (route) => {
    asked += 1;
    if (asked > 1) {
      return route.continue();
    }
    await answered.promise;
    return route.abort();
  });
  await page.goto(show.path);
  await expect.poll(() => asked).toBe(1);
  await expect(page.getByRole('heading', { name: 'Choose your place' })).toBeVisible();
  await expect(page.getByText('Reconnecting')).toHaveCount(0);

  answered.resolve();
  await expect(page.getByText('Reconnecting')).toBeVisible();
  await expect(page.getByText('Updates live')).toBeVisible({ timeout: 15_000 });
});
