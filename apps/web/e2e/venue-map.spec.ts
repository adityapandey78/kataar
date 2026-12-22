import { expect, type Page, test } from '@playwright/test';
import { type Show, showOnSale, signInWithCode } from '@e2e/support';
import { theatreWithMap } from '@e2e/venues';

const map = (page: Page) => page.getByRole('img', { name: /Map of the venue/ });

/** Clicks a point of the map, given as shares of its width and height. */
async function tapBetween(page: Page, x: number, y: number) {
  const box = (await map(page).boundingBox())!;
  await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
}

test('a seat picked on the map can be held', async ({ page }) => {
  const show = await showOnSale({ venue: theatreWithMap });
  await page.goto(show.path);
  await page.getByRole('link', { name: 'Sign in to choose' }).click();
  await signInWithCode(page);
  await page.waitForURL(`**${show.path}`);
  await expect(map(page).locator('canvas')).toBeVisible();
  await expect(page.getByText('Only 20 left')).toBeVisible(); // live data is in

  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  await zoomIn.click();
  await page.getByRole('button', { name: 'Whole venue' }).click();
  await expect(page.getByRole('button', { name: 'Zoom out' })).toBeDisabled();

  await tapBetween(page, 0.52, 0.82); // front rows, just right of the aisle: goes closer first when seats are small
  const hold = page.getByRole('button', { name: 'Hold 1 ticket' });
  await expect(async () => {
    if (!(await hold.isVisible())) await tapBetween(page, 0.52, 0.5);
    await expect(hold).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await expect(page.getByText(/^Stalls [AB]\d+$/)).toBeVisible();
  await hold.click();
  await page.waitForURL('**/checkout/**');
});

test('a venue without positions sells from the list alone', async ({ page }) => {
  const show = await showOnSale();
  await page.goto(show.path);
  await expect(page.getByText('Only 20 left')).toBeVisible();
  await expect(map(page)).toHaveCount(0);
});

test('tapping a seat before signing in says what to do, and stays after the finger lifts', async ({ page }, { project }) => {
  test.skip(project.name !== 'phone', 'needs a touch screen');
  const show = await showOnSale({ venue: theatreWithMap });
  await page.goto(show.path);
  await map(page).locator('canvas').waitFor();
  await map(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(500);
  const box = (await map(page).boundingBox())!;
  // On a phone's square map, seat 6 of row A is just right of the middle and 0.84 of the way down
  await page.touchscreen.tap(box.x + box.width * 0.54, box.y + box.height * 0.835);
  await page.waitForTimeout(600);
  await expect(page.getByText('Sign in to choose seats')).toBeVisible();
});

type Finger = { x: number; y: number };

/**
 * Moves fingers across the screen, each from its first point to its second. Real touch events, because Chrome's
 * ready-made gestures (`Input.synthesizeScrollGesture`) never scroll the page on Linux, where CI runs.
 */
async function drag(page: Page, fingers: [from: Finger, to: Finger][]) {
  const touch = await page.context().newCDPSession(page);
  const steps = 10;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers.map(([from], id) => ({ ...from, id })) });
  for (let step = 1; step <= steps; step++) {
    const touchPoints = fingers.map(([from, to], id) => ({ x: from.x + ((to.x - from.x) * step) / steps, y: from.y + ((to.y - from.y) * step) / steps, id }));
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints });
    await page.waitForTimeout(16);
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.detach();
}

test('two fingers zoom the map, one finger scrolls the page past it', async ({ page }, { project }) => {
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
    await drag(page, [[{ x, y }, { x, y: y - 150 }]]);
  };
  const scrolled = () => page.evaluate(() => window.scrollY);

  const before = await scrolled();
  await swipeUp();
  await expect.poll(scrolled).toBeGreaterThan(before);

  await map(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const { x, y } = await centre();
  await drag(page, [
    [{ x: x - 40, y }, { x: x - 100, y }],
    [{ x: x + 40, y }, { x: x + 100, y }],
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
async function openMap(page: Page): Promise<{ show: Show; looksAs(picture: Buffer): Promise<boolean>; picture: Buffer }> {
  const show = await showOnSale({ venue: theatreWithMap });
  await page.goto(show.path);
  await map(page).locator('canvas').waitFor();
  await expect(page.getByText('Only 20 left')).toBeVisible();
  await map(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(500);
  const picture = await map(page).screenshot();
  return { show, picture, looksAs: async (other) => (await map(page).screenshot()).equals(other) };
}

test('the map comes back after the phone takes its graphics memory', async ({ page }) => {
  const { picture, looksAs } = await openMap(page);
  const canvas = map(page).locator('canvas');
  const handle = await canvas.evaluateHandle((element: HTMLCanvasElement) => element.getContext('webgl2')!.getExtension('WEBGL_lose_context')!);
  await handle.evaluate((context) => context.loseContext());
  await expect.poll(() => looksAs(picture)).toBe(false);
  await handle.evaluate((context) => context.restoreContext());
  await expect.poll(() => looksAs(picture)).toBe(true);
});

test('without WebGL the list still sells', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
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

  const event = `/v1/store/${show.slug}/events/${show.eventId}`;
  const { sections } = (await (await show.organizer.get(event)).json()) as { sections: { id: string; name: string }[] };
  const stalls = sections.find(({ name }) => name === 'Stalls')!;
  const { seatIds } = (await (await show.organizer.get(`${event}/sections/${stalls.id}/seats`)).json()) as { seatIds: string[] };
  const hold = await show.organizer.post(`/v1/events/${show.eventId}/holds`, { data: { seatIds: seatIds.slice(0, 10), generalAdmission: [] } });
  expect(hold.ok()).toBe(true);

  await expect(async () => {
    await point();
    await expect(page.getByText('Stalls, row A, seat 6, taken')).toBeVisible({ timeout: 300 });
  }).toPass();
});
